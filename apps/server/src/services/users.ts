import type { z } from 'zod';
import type { Me, Profile as ProfileDto } from '@vybex/shared';
import type { updateMeBody } from '@vybex/validation';
import { isDuplicate } from '../config/db.js';
import * as M from '../models/index.js';
import { verifyPassword } from '../utils/crypto.js';
import { badRequest, forbidden, notFound, unauthorized } from '../utils/errors.js';
import { before, oid, paginate } from '../utils/cursor.js';
import { leaveConversation } from '../sockets/hub.js';
import { leaveCommunity } from './communities.js';
import { notify } from './notify.js';
import { card, CARD, cards } from './present.js';
import { revokeAll } from './tokens.js';
import { deleteMedia } from './media.js';
import { activeProfile, followState, isBlockedPair, loadViewer, type Viewer } from './viewer.js';
const { Block, Follow, Media, Mute, Post, Profile, User } = M;

type Doc = Awaited<ReturnType<typeof activeProfile>>;
export async function presentProfile(p: Doc, v: Viewer): Promise<ProfileDto> {
  const id = String(p._id), isMe = id === v.id;
  const iBlocked = Boolean(v.id && v.blocked.has(id));
  const followsYou = Boolean(v.id && !isMe && (await Follow.exists({ from: id, to: v.id, status: 'active' })));
  return {
    ...card(p), bio: p.bio, coverUrl: p.coverUrl ?? null, links: p.links, interests: p.interests as ProfileDto['interests'], isPrivate: p.isPrivate,
    counts: { posts: p.counts!.posts, followers: p.counts!.followers, following: p.counts!.following, subscribers: p.counts!.subscribers, wins: p.counts!.wins }, subscribed: Boolean(v.id && !isMe && (await M.Subscription.exists({ from: v.id, to: id }))), followState: followState(v, id), followsYou, isMe, isBlocked: iBlocked, isMuted: v.muted.has(id),
    canView: isMe || (!iBlocked && (!p.isPrivate || v.following.has(id))),
  };
}
export async function getProfile(username: string, v: Viewer) {
  const p = await Profile.findOne({ username, active: true }).lean();
  // Someone who blocked you looks the same as an account that does not exist. If you blocked them, you can still open it to unblock.
  if (!p || (v.id && (await Block.exists({ from: p._id, to: v.id })))) throw notFound('This account is not available');
  return presentProfile(p, v);
}
export async function getMe(id: string): Promise<Me> {
  const [u, p, v] = await Promise.all([User.findById(id).lean(), activeProfile(id), loadViewer(id)]);
  return { ...(await presentProfile(p, v)), email: u!.email, emailVerified: u!.emailVerified, hasPassword: Boolean(u!.passwordHash), twoFactor: Boolean(u!.totpSecret), role: u!.role, onboarded: p.onboarded, language: p.language, country: p.country ?? null, privacy: { messages: p.privacy!.messages, showActivity: p.privacy!.showActivity, personalization: p.privacy!.personalization, pushEnabled: p.privacy!.pushEnabled } };
}
export async function updateMe(id: string, b: z.output<typeof updateMeBody>) {
  const { avatarMediaId, coverMediaId, privacy, ...rest } = b;
  const set: Record<string, unknown> = { ...rest };
  for (const [k, v] of Object.entries(privacy ?? {})) set[`privacy.${k}`] = v;
  for (const [mid, field, thumb] of [[avatarMediaId, 'avatarUrl', true], [coverMediaId, 'coverUrl', false]] as const) {
    if (mid === undefined) continue;
    if (mid === null) { set[field] = null; continue; }
    const m = await Media.findOneAndUpdate({ _id: mid, ownerId: id, type: 'image', status: 'ready', isPrivate: { $ne: true } }, { inUse: true }).lean();
    if (!m) throw badRequest('Upload the picture again', 'media_missing');
    set[field] = thumb ? m.thumbUrl : m.url;
  }
  await Profile.updateOne({ _id: id }, { $set: set });
  if (b.isPrivate === true) await Promise.all([Post.updateMany({ authorId: id, communityId: null }, { audience: 'followers' }), Post.updateMany({ authorId: id, communityId: { $ne: null } }, { audience: 'community' })]);
  if (b.isPrivate === false) {
    await Post.updateMany({ authorId: id, communityId: null }, [{ $set: { audience: '$visibility' } }], { updatePipeline: true });
    // Going public accepts everyone who was waiting.
    for (const f of await Follow.find({ to: id, status: 'requested' }, 'from').lean()) await answerRequest(id, String(f.from), true);
  }
  return getMe(id);
}
const bump = (from: string, to: string, by: 1 | -1) => Promise.all([Profile.updateOne({ _id: from }, { $inc: { 'counts.following': by } }), Profile.updateOne({ _id: to }, { $inc: { 'counts.followers': by } })]);
export async function follow(me: string, to: string) {
  if (me === to) throw badRequest('You cannot follow yourself');
  const p = await activeProfile(to);
  if (await isBlockedPair(me, to)) throw notFound('This account is not available');
  const status = p.isPrivate ? 'requested' : 'active';
  try { await Follow.create({ from: me, to, status }); } catch (e) { if (!isDuplicate(e)) throw e; const f = await Follow.findOne({ from: me, to }).lean(); return { followState: f?.status === 'active' ? 'following' : 'requested' }; }
  if (status === 'active') await bump(me, to, 1);
  await notify({ userId: to, actorId: me, type: status === 'active' ? 'follow' : 'follow_request', once: me });
  return { followState: status === 'active' ? 'following' : 'requested' };
}
export async function unfollow(me: string, to: string) {
  const f = await Follow.findOneAndDelete({ from: me, to }).lean();
  if (f?.status === 'active') await bump(me, to, -1);
  if (f?.status === 'requested') await M.Notification.deleteOne({ userId: to, dedupeKey: `follow_request:${me}` });
  return { followState: 'none' };
}
export async function answerRequest(me: string, from: string, accept: boolean) {
  const f = accept ? await Follow.findOneAndUpdate({ from, to: me, status: 'requested' }, { status: 'active' }).lean() : await Follow.findOneAndDelete({ from, to: me, status: 'requested' }).lean();
  if (!f) throw notFound('That request is no longer waiting');
  await M.Notification.deleteOne({ userId: me, dedupeKey: `follow_request:${from}` });
  if (accept) { await bump(from, me, 1); await notify({ userId: from, actorId: me, type: 'follow_accepted', once: me }); }
}
export async function listFollows(username: string, dir: 'followers' | 'following', q: { cursor?: string; limit: number }, v: Viewer) {
  const p = await getProfile(username, v);
  if (!p.canView) throw forbidden('This account is private');
  const rows = await Follow.find({ [dir === 'followers' ? 'to' : 'from']: p.id, status: 'active', ...before(q.cursor) }).sort({ _id: -1 }).limit(q.limit + 1).lean();
  const page = paginate(rows, q.limit), side = dir === 'followers' ? 'from' : 'to';
  return withState(page.rows.map((r) => String(r[side])).filter((i) => !v.blocked.has(i)), page.nextCursor, v);
}
async function withState(ids: string[], nextCursor: string | null, v: Viewer) {
  const m = await cards(ids);
  return { items: ids.map((i) => ({ ...m.get(i)!, followState: followState(v, i), isMe: i === v.id })).filter((x) => x.id), nextCursor };
}
export async function followRequests(me: string) { const r = await Follow.find({ to: me, status: 'requested' }).sort({ _id: -1 }).limit(100).lean(); return withState(r.map((x) => String(x.from)), null, await loadViewer(me)); }
export async function suggestions(me: string) {
  const v = await loadViewer(me), p = await activeProfile(me);
  const not = [me, ...v.following, ...v.requested, ...v.blocked, ...v.muted].map(oid);
  const base = { _id: { $nin: not }, active: true, isPrivate: false };
  const near = await Profile.find({ ...base, interests: { $in: p.interests } }, `${CARD} bio interests counts`).sort({ 'counts.followers': -1 }).limit(12).lean();
  const more = near.length >= 12 ? [] : await Profile.find({ ...base, _id: { $nin: [...not, ...near.map((n) => n._id)] } }, `${CARD} bio interests counts`).sort({ 'counts.followers': -1 }).limit(12 - near.length).lean();
  return { items: [...near, ...more].map((x) => ({ ...card(x), bio: x.bio, followers: x.counts!.followers, shared: x.interests.filter((i) => p.interests.includes(i)), followState: 'none' as const })) };
}
export async function block(me: string, to: string) {
  if (me === to) throw badRequest('You cannot block yourself');
  if (!(await Profile.exists({ _id: to }))) throw notFound('This account is not available');
  await Block.updateOne({ from: me, to }, {}, { upsert: true });
  await Promise.all([unfollow(me, to), unfollow(to, me), subscribe(me, to, false), subscribe(to, me, false), M.CloseFriend.deleteMany({ $or: [{ from: me, to }, { from: to, to: me }] })]);
  const c = await M.Conversation.findOne({ directKey: [me, to].sort().join(':') }, '_id').lean();
  // Stop typing, online and read updates between the two people.
  if (c) { leaveConversation(me, String(c._id)); leaveConversation(to, String(c._id)); }
}
export async function subscribe(me: string, to: string, on: boolean) {
  if (!on) { if ((await M.Subscription.deleteOne({ from: me, to })).deletedCount) await Profile.updateOne({ _id: to }, { $inc: { 'counts.subscribers': -1 } }); return { subscribed: false }; }
  if (me === to) throw badRequest('You cannot subscribe to yourself');
  await activeProfile(to);
  if (await isBlockedPair(me, to)) throw notFound('This account is not available');
  try { await M.Subscription.create({ from: me, to }); } catch (e) { if (isDuplicate(e)) return { subscribed: true }; throw e; }
  await Profile.updateOne({ _id: to }, { $inc: { 'counts.subscribers': 1 } });
  await notify({ userId: to, actorId: me, type: 'subscribe', once: me });
  return { subscribed: true };
}
export async function closeFriends(me: string) { const [r, f] = await Promise.all([M.CloseFriend.find({ from: me }).lean(), Follow.find({ to: me, status: 'active' }).sort({ _id: -1 }).limit(300).lean()]); const on = new Set(r.map((x) => String(x.to))), c = await cards(f.map((x) => x.from)); return { items: [...c.values()].filter((x) => x.id).map((x) => ({ ...x, close: on.has(x.id) })) }; }
export async function setClose(me: string, to: string, on: boolean) { if (!on) { await M.CloseFriend.deleteOne({ from: me, to }); return; } if (!(await Follow.exists({ from: to, to: me, status: 'active' }))) throw badRequest('Only your followers can be close friends'); await M.CloseFriend.updateOne({ from: me, to }, {}, { upsert: true }); }
export const unblock = (me: string, to: string) => Block.deleteOne({ from: me, to }).then(() => undefined);
export async function mute(me: string, to: string, on: boolean) {
  if (me === to) throw badRequest('You cannot mute yourself');
  if (on) await Mute.updateOne({ from: me, to }, {}, { upsert: true }); else await Mute.deleteOne({ from: me, to });
}
export async function listRestricted(me: string) {
  const [b, m] = await Promise.all([Block.find({ from: me }).sort({ _id: -1 }).limit(200).lean(), Mute.find({ from: me }).sort({ _id: -1 }).limit(200).lean()]);
  const c = await cards([...b, ...m].map((x) => x.to));
  return { blocked: b.map((x) => c.get(String(x.to))!).filter((x) => x.id), muted: m.map((x) => c.get(String(x.to))!).filter((x) => x.id) };
}
export async function exportData(id: string) {
  const u = (await User.findById(id, 'email emailVerified dateOfBirth role createdAt').lean())!;
  const own = { userId: id };
  const [profile, posts, comments, messages, follows, likes, bookmarks, votes, blocks, sessions, ai] = await Promise.all([
    Profile.findById(id, '-__v').lean(), Post.find({ authorId: id, status: { $ne: 'removed' } }, '-__v').lean(), M.Comment.find({ authorId: id, deletedAt: null }, '-__v').lean(),
    M.Message.find({ senderId: id, deletedAt: null }, 'conversationId text createdAt').lean(), Follow.find({ $or: [{ from: id }, { to: id }] }, 'from to status createdAt').lean(),
    M.Reaction.find(own, 'targetType targetId createdAt').lean(), M.Bookmark.find(own, 'postId createdAt').lean(), M.PollVote.find(own, 'postId optionId').lean(), Block.find({ from: id }, 'to createdAt').lean(),
    M.Session.find(own, 'deviceName createdAt lastUsedAt revokedAt').lean(), M.AIConversation.find(own).lean(),
  ]);
  const aiMessages = await M.AIMessage.find({ conversationId: { $in: ai.map((a) => a._id) } }, 'conversationId role text createdAt').lean();
  return { exportedAt: new Date().toISOString(), account: u, profile, posts, comments, messagesYouSent: messages, follows, likes, bookmarks, votes, blocks, sessions, ai: { conversations: ai, messages: aiMessages } };
}
export const DELETE_GRACE_DAYS = 30;
export async function requestDeletion(id: string, password: string) {
  const u = await User.findById(id).lean();
  if (u?.passwordHash && !(await verifyPassword(u.passwordHash, password))) throw unauthorized('That password is wrong', 'invalid_credentials');
  if (u?.role === 'admin' && (await User.countDocuments({ role: 'admin', status: 'active' })) <= 1) throw forbidden('Make someone else an admin before you delete the last admin account');
  await User.updateOne({ _id: id }, { status: 'deleting', deleteAfter: new Date(Date.now() + DELETE_GRACE_DAYS * 864e5) });
  await Promise.all([Profile.updateOne({ _id: id }, { active: false }), Post.updateMany({ authorId: id }, { hidden: true })]);
  await revokeAll(id);
}
/** Final deletion after the waiting period. Messages stay in other people's chats, without a name or text. */
export async function purgeAccount(id: string) {
  const follows = await Follow.find({ $or: [{ from: id }, { to: id }], status: 'active' }).lean();
  for (const f of follows) await bump(String(f.from), String(f.to), -1);
  const posts = (await Post.find({ authorId: id }, '_id repostOf').lean());
  for (const r of posts.filter((p) => p.repostOf)) await Post.updateOne({ _id: r.repostOf }, { $inc: { 'counts.reposts': -1 } });
  for (const r of await M.Reaction.find({ userId: id }).lean()) {
    if (r.targetType === 'post') await Post.updateOne({ _id: r.targetId }, { $inc: { 'counts.likes': -1 } }); else await M.Comment.updateOne({ _id: r.targetId }, { $inc: { likes: -1 } });
  }
  for (const c of await M.Comment.find({ authorId: id, deletedAt: null }, 'postId parentId').lean()) {
    await Post.updateOne({ _id: c.postId }, { $inc: { 'counts.comments': -1 } });
    if (c.parentId) await M.Comment.updateOne({ _id: c.parentId }, { $inc: { replyCount: -1 } });
  }
  for (const x of await M.Subscription.find({ from: id }).lean()) await Profile.updateOne({ _id: x.to }, { $inc: { 'counts.subscribers': -1 } });
  for (const x of await M.CommunityMember.find({ userId: id, state: 'active' }).lean()) await leaveCommunity(String(x.communityId), id);
  const lists = await M.Playlist.find({ userId: id }, '_id').lean(), both = { $or: [{ from: id }, { to: id }] };
  await Promise.all([M.Subscription.deleteMany(both), M.CloseFriend.deleteMany(both), M.CommunityMember.deleteMany({ userId: id }), M.Story.deleteMany({ userId: id }), M.StoryView.deleteMany({ userId: id }), M.MemeVote.deleteMany({ userId: id }), M.MemeBattle.deleteMany({ $or: [{ aId: id }, { bId: id }] }), M.PlaylistItem.deleteMany({ playlistId: { $in: lists.map((l) => l._id) } }), M.Playlist.deleteMany({ userId: id }), M.WatchHistory.deleteMany({ userId: id }), M.Streak.deleteMany({ key: { $regex: id } })]);
  const pids = posts.map((p) => p._id), ai = await M.AIConversation.find({ userId: id }, '_id').lean(), own = { userId: id };
  await deleteMedia((await Media.find({ ownerId: id }, '_id').lean()).map((m) => m._id));
  await Promise.all([
    Post.deleteMany({ $or: [{ authorId: id }, { repostOf: { $in: pids } }] }), M.Comment.deleteMany({ postId: { $in: pids } }), M.Comment.updateMany({ authorId: id }, { text: '[deleted]', deletedAt: new Date() }), M.Reaction.deleteMany({ $or: [own, { targetId: { $in: pids } }] }),
    M.Bookmark.deleteMany({ $or: [own, { postId: { $in: pids } }] }), M.HiddenPost.deleteMany(own), M.PollVote.deleteMany(own), M.Engagement.deleteMany({ $or: [own, { postId: { $in: pids } }] }),
    M.Message.updateMany({ senderId: id }, { text: '', deletedAt: new Date(), sharedPostId: null, mediaId: null }), M.ConversationMember.updateMany(own, { state: 'left' }),
    M.Notification.deleteMany({ $or: [own, { actorId: id }] }), M.AIConversation.deleteMany(own), M.AIMessage.deleteMany({ conversationId: { $in: ai.map((a) => a._id) } }), M.AIUsage.deleteMany(own),
    Follow.deleteMany({ $or: [{ from: id }, { to: id }] }), Block.deleteMany({ $or: [{ from: id }, { to: id }] }), Mute.deleteMany({ $or: [{ from: id }, { to: id }] }),
    M.Session.deleteMany(own), M.PushToken.deleteMany(own), M.VerificationCode.deleteMany(own), M.Report.deleteMany({ reporterId: id }), Profile.deleteOne({ _id: id }), User.deleteOne({ _id: id }),
  ]);
}
