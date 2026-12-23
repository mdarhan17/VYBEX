import { Types } from 'mongoose';
import type { ReportReason } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { AuditLog, Comment, ConversationMember, Message, ModerationAction, Post, Profile, Report, User } from '../models/index.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';
import { deleteMedia } from './media.js';
import { cards } from './present.js';
import { privateUrl } from './privateMedia.js';
import { removeComment, removePost, visiblePost } from './posts.js';
import { revokeAll } from './tokens.js';
import type { Viewer } from './viewer.js';
import type { AuthUser } from '../middleware/auth.js';

type TargetType = 'user' | 'post' | 'comment' | 'message';
export async function report(v: Viewer, b: { targetType: TargetType; targetId: string; reason: ReportReason; details: string }) {
  const gone = () => notFound('This is no longer available');
  let targetUserId = b.targetId, snapshot = '', mediaId: Types.ObjectId | null = null;
  if (b.targetType === 'user') { const p = await Profile.findById(b.targetId).lean(); if (!p) throw gone(); snapshot = `@${p.username}: ${p.bio}`; }
  if (b.targetType === 'post') { const p = await visiblePost(b.targetId, v); targetUserId = String(p.authorId); snapshot = p.text; }
  if (b.targetType === 'comment') { const c = await Comment.findOne({ _id: b.targetId, deletedAt: null }).lean(); if (!c) throw gone(); await visiblePost(String(c.postId), v); targetUserId = String(c.authorId); snapshot = c.text; }
  if (b.targetType === 'message') {
    const m = await Message.findOne({ _id: b.targetId, deletedAt: null }).lean();
    if (!m || !(await ConversationMember.exists({ conversationId: m.conversationId, userId: v.id!, state: { $ne: 'left' } }))) throw gone();
    targetUserId = String(m.senderId); snapshot = m.text; mediaId = m.isSnap || m.mediaType === 'audio' ? null : m.mediaId ?? null; if (m.isSnap) snapshot = snapshot || '[Snap: the file is not kept]'; if (m.mediaType === 'audio') snapshot = '[Voice note]';
  }
  if (targetUserId === v.id) throw forbidden('You cannot report yourself');
  try { await Report.create({ reporterId: v.id!, ...b, targetUserId, snapshot: snapshot.slice(0, 1000), mediaId }); } catch (e) { if (isDuplicate(e)) throw conflict('You already reported this. A moderator will look at it.', 'already_reported'); throw e; }
}
export const audit = (actorId: string, action: string, target = '', meta: Record<string, unknown> = {}) => AuditLog.create({ actorId, action, target, meta });
/** One queue entry per reported item, with the most reported first. */
export async function queue(status: 'open' | 'actioned' | 'dismissed') {
  const rows = await Report.aggregate<{ _id: { type: string; id: Types.ObjectId }; count: number; reasons: string[]; details: string[]; snapshot: string; user: Types.ObjectId; at: Date; mediaId: Types.ObjectId | null }>([
    { $match: { status } }, { $sort: { _id: -1 } },
    { $group: { _id: { type: '$targetType', id: '$targetId' }, count: { $sum: 1 }, reasons: { $addToSet: '$reason' }, details: { $push: '$details' }, snapshot: { $first: '$snapshot' }, mediaId: { $first: '$mediaId' }, user: { $first: '$targetUserId' }, at: { $first: '$createdAt' } } },
    { $sort: { count: -1, at: -1 } }, { $limit: 100 },
  ]);
  const people = await cards(rows.map((r) => r.user));
  const status_ = new Map((await User.find({ _id: { $in: rows.map((r) => r.user) } }, 'status').lean()).map((u) => [String(u._id), u.status]));
  return { items: rows.map((r) => ({ targetType: r._id.type, targetId: String(r._id.id), reports: r.count, reasons: r.reasons, details: r.details.filter(Boolean).slice(0, 5), snapshot: r.snapshot, photoUrl: r.mediaId && status === 'open' ? privateUrl(String(r.mediaId), 'thumb') : null, user: { ...people.get(String(r.user))!, id: String(r.user), status: status_.get(String(r.user)) ?? 'deleted' }, latestAt: r.at.toISOString() })) };
}
export async function setSuspended(actor: AuthUser, userId: string, suspended: boolean, reason: string) {
  const u = await User.findById(userId).lean();
  if (!u) throw notFound('No such user');
  if (userId === actor.id) throw forbidden('You cannot suspend yourself');
  if (u.role !== 'user' && actor.role !== 'admin') throw forbidden('Only an admin can do this to staff');
  if (suspended ? u.status !== 'active' : u.status !== 'suspended') throw conflict(`This account is ${u.status}`);
  await User.updateOne({ _id: userId }, { status: suspended ? 'suspended' : 'active', suspendedReason: suspended ? reason || 'Broke the community rules' : null });
  await Promise.all([Profile.updateOne({ _id: userId }, { active: !suspended }), Post.updateMany({ authorId: userId }, { hidden: suspended })]);
  if (suspended) await revokeAll(userId);
  await ModerationAction.create({ moderatorId: actor.id, action: suspended ? 'suspend_user' : 'restore_user', targetType: 'user', targetId: userId, targetUserId: userId, note: reason });
  await audit(actor.id, suspended ? 'user.suspend' : 'user.restore', userId, { reason });
}
export async function resolve(actor: AuthUser, b: { targetType: TargetType; targetId: string; action: 'dismiss' | 'remove_content' | 'suspend_user'; note: string }) {
  const r = await Report.findOne({ targetType: b.targetType, targetId: b.targetId, status: 'open' }).lean();
  if (!r) throw notFound('This report was already handled');
  if (b.action === 'remove_content') {
    if (b.targetType === 'post') await removePost(b.targetId);
    else if (b.targetType === 'comment') await removeComment(b.targetId);
    else throw conflict('Only posts and comments can be removed. Dismiss the report or suspend the account.');
  }
  if (b.action === 'suspend_user') await setSuspended(actor, String(r.targetUserId), true, b.note);
  await Report.updateMany({ targetType: b.targetType, targetId: b.targetId, status: 'open' }, { status: b.action === 'dismiss' ? 'dismissed' : 'actioned' });
  // If the sender already deleted the message, its photo was only kept for this decision.
  if (r.mediaId && !(await Message.exists({ mediaId: r.mediaId }))) await deleteMedia([r.mediaId]);
  if (b.action !== 'suspend_user') await ModerationAction.create({ moderatorId: actor.id, action: b.action, targetType: b.targetType, targetId: b.targetId, targetUserId: r.targetUserId, note: b.note });
  await audit(actor.id, `report.${b.action}`, `${b.targetType}:${b.targetId}`, { note: b.note });
}
