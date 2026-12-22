import type { Conversation as ConvDto, Message as MsgDto } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { Conversation, ConversationMember, Follow, Message, Profile } from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { joinConversation, leaveConversation, presence, toConversation, toUser } from '../sockets/hub.js';
import { cards, presentByIds } from './present.js';
import { activeProfile, isBlockedPair, loadViewer, type Viewer } from './viewer.js';

type MsgDoc = NonNullable<Awaited<ReturnType<typeof findMsg>>>;
const findMsg = (id: string) => Message.findById(id).lean();
export async function presentMessages(rows: MsgDoc[], v: Viewer): Promise<MsgDto[]> {
  const replies = await Message.find({ _id: { $in: rows.flatMap((r) => (r.replyToId ? [r.replyToId] : [])) } }).lean();
  const [people, posts] = await Promise.all([cards([...rows, ...replies].map((r) => r.senderId)), presentByIds(rows.flatMap((r) => (r.sharedPostId ? [String(r.sharedPostId)] : [])), v)]);
  const rm = new Map(replies.map((r) => [String(r._id), r])), pm = new Map(posts.map((p) => [p.id, p]));
  return rows.map((r) => {
    const q = r.replyToId ? rm.get(String(r.replyToId)) : null;
    return {
      id: String(r._id), clientId: r.clientId, conversationId: String(r.conversationId), seq: r.seq, sender: people.get(String(r.senderId))!, text: r.deletedAt ? '' : r.text,
      replyTo: q && !r.deletedAt ? { id: String(q._id), text: q.deletedAt ? 'Deleted message' : q.text.slice(0, 120) || 'Shared a post', senderName: people.get(String(q.senderId))!.displayName } : null,
      sharedPost: r.sharedPostId && !r.deletedAt ? pm.get(String(r.sharedPostId)) ?? null : null, deleted: Boolean(r.deletedAt), editedAt: r.editedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
    };
  });
}
export async function membership(conversationId: string, userId: string) {
  const m = await ConversationMember.findOne({ conversationId, userId, state: { $ne: 'left' } }).lean();
  if (!m) throw notFound('This chat is not available');
  return m;
}
const active = (conversationId: string) => ConversationMember.find({ conversationId, state: { $ne: 'left' } }).lean();

export async function presentConversations(ids: string[], v: Viewer): Promise<ConvDto[]> {
  const [convs, members] = await Promise.all([Conversation.find({ _id: { $in: ids } }).lean(), ConversationMember.find({ conversationId: { $in: ids }, state: { $ne: 'left' } }).lean()]);
  const people = await Profile.find({ _id: { $in: members.map((m) => m.userId) } }, 'privacy').lean();
  const shows = new Set(people.filter((p) => p.privacy?.showActivity !== false).map((p) => String(p._id)));
  const [c, online, last] = await Promise.all([cards(members.map((m) => m.userId)), presence.many([...shows].filter((x) => !v.blocked.has(x))), Message.find({ _id: { $in: convs.flatMap((x) => (x.lastMessageId ? [x.lastMessageId] : [])) } }).lean().then((r) => presentMessages(r, v))]);
  const cm = new Map(convs.map((x) => [String(x._id), x])), lm = new Map(last.map((l) => [l.id, l]));
  return ids.flatMap((id) => {
    const conv = cm.get(id), mine = members.find((m) => String(m.conversationId) === id && String(m.userId) === v.id);
    if (!conv || !mine) return [];
    const mem = members.filter((m) => String(m.conversationId) === id);
    const other = mem.find((m) => String(m.userId) !== v.id), oc = other ? c.get(String(other.userId))! : null;
    return [{
      id, type: conv.type, title: conv.type === 'direct' ? oc?.displayName ?? 'Unavailable account' : conv.title ?? 'Group', avatarUrl: conv.type === 'direct' ? oc?.avatarUrl ?? null : null,
      members: mem.map((m) => ({ ...c.get(String(m.userId))!, role: m.role, lastReadSeq: m.state === 'request' ? 0 : m.lastReadSeq, lastDeliveredSeq: m.state === 'request' ? 0 : m.lastDeliveredSeq, online: online.has(String(m.userId)) })),
      lastMessage: conv.lastMessageId ? lm.get(String(conv.lastMessageId)) ?? null : null, unread: Math.max(0, conv.lastSeq - mine.lastReadSeq), muted: mine.muted, archived: mine.archived, request: mine.state === 'request', updatedAt: mine.activityAt.toISOString(),
    } satisfies ConvDto];
  });
}
export async function listConversations(me: string, q: { cursor?: string; limit: number }, box: 'inbox' | 'requests' | 'archived') {
  const at = q.cursor ? new Date(Number(q.cursor)) : null;
  if (at && Number.isNaN(+at)) throw badRequest('Invalid cursor');
  const rows = await ConversationMember.find({ userId: me, state: box === 'requests' ? 'request' : 'active', archived: box === 'archived', ...(at ? { activityAt: { $lt: at } } : {}) }).sort({ activityAt: -1 }).limit(q.limit + 1).lean();
  const page = rows.slice(0, q.limit);
  // Opening a chat creates it, but nobody should see an empty one in their list.
  const items = (await presentConversations(page.map((r) => String(r.conversationId)), await loadViewer(me))).filter((c) => c.lastMessage || c.type === 'group');
  return { items, nextCursor: rows.length > q.limit ? String(+page[page.length - 1]!.activityAt) : null };
}
/** Decides whether `from` may start a chat with `to`, and whether it arrives as a request. */
async function reach(from: string, to: string): Promise<'active' | 'request'> {
  const p = await activeProfile(to);
  if (await isBlockedPair(from, to)) throw notFound('This account is not available');
  const known = Boolean(await Follow.exists({ from: to, to: from, status: 'active' }));
  const rule = p.privacy!.messages;
  if (rule === 'none' || (rule === 'following' && !known)) throw forbidden(`${p.displayName} only accepts messages from people they follow`, 'messages_restricted');
  return known ? 'active' : 'request';
}
export async function createConversation(me: string, memberIds: string[], title?: string) {
  const others = [...new Set(memberIds)].filter((m) => m !== me);
  if (!others.length) throw badRequest('Choose at least one person');
  if (others.length === 1 && !title) {
    const directKey = [me, others[0]!].sort().join(':');
    let c = await Conversation.findOne({ directKey }).lean();
    if (!c) {
      const state = await reach(me, others[0]!);
      try {
        c = (await Conversation.create({ type: 'direct', directKey, createdBy: me })).toObject();
        await ConversationMember.insertMany([{ conversationId: c._id, userId: me }, { conversationId: c._id, userId: others[0], state }]);
        joinConversation(me, String(c._id)); if (state === 'active') joinConversation(others[0]!, String(c._id));
      } catch (e) { if (!isDuplicate(e)) throw e; c = (await Conversation.findOne({ directKey }).lean())!; }
    }
    return (await presentConversations([String(c._id)], await loadViewer(me)))[0]!;
  }
  if (!title) throw badRequest('Name the group');
  const states = await Promise.all(others.map((o) => reach(me, o)));
  const c = await Conversation.create({ type: 'group', title, createdBy: me }), id = String(c._id);
  await ConversationMember.insertMany([{ conversationId: id, userId: me, role: 'admin' }, ...others.map((userId, i) => ({ conversationId: id, userId, state: states[i] }))]);
  joinConversation(me, id); others.forEach((o, i) => { if (states[i] === 'active') joinConversation(o, id); toUser(o, 'conversation:updated', { conversationId: id }); });
  return (await presentConversations([id], await loadViewer(me)))[0]!;
}
export async function acceptRequest(id: string, me: string) {
  const r = await ConversationMember.updateOne({ conversationId: id, userId: me, state: 'request' }, { state: 'active' });
  if (!r.matchedCount) throw notFound('That request is no longer waiting');
  joinConversation(me, id);
  return (await presentConversations([id], await loadViewer(me)))[0]!;
}
export async function leave(id: string, me: string) {
  const m = await membership(id, me);
  const c = (await Conversation.findById(id).lean())!;
  if (c.type === 'direct' && m.state !== 'request') throw badRequest('Archive this chat instead');
  if (c.type === 'direct') { await ConversationMember.deleteMany({ conversationId: id }); await Message.deleteMany({ conversationId: id }); await Conversation.deleteOne({ _id: id }); }
  else {
    await ConversationMember.updateOne({ _id: m._id }, { state: 'left' });
    // A group always keeps one admin.
    if (m.role === 'admin' && !(await ConversationMember.exists({ conversationId: id, role: 'admin', state: 'active' }))) await ConversationMember.findOneAndUpdate({ conversationId: id, state: 'active' }, { role: 'admin' }, { sort: { _id: 1 } });
  }
  leaveConversation(me, id); toConversation(id, 'conversation:updated', { conversationId: id });
}
async function broadcast(event: 'message:new' | 'message:updated', doc: MsgDoc) {
  // Each person gets their own copy, because a shared post may be visible to some members only.
  const members = await active(String(doc.conversationId));
  await Promise.all(members.map(async (m) => { const id = String(m.userId); const [dto] = await presentMessages([doc], doc.sharedPostId ? await loadViewer(id) : { id, blocked: new Set(), muted: new Set(), following: new Set(), requested: new Set() }); toUser(id, event, dto!); }));
}
/** `clientId` makes retries safe: sending the same message twice returns the first copy. */
export async function sendMessage(id: string, me: string, b: { clientId: string; text: string; replyToId?: string; sharedPostId?: string }) {
  const mine = await membership(id, me), v = await loadViewer(me);
  const dup = await Message.findOne({ senderId: me, clientId: b.clientId }).lean();
  if (dup) { if (String(dup.conversationId) !== id) throw badRequest('That message id is already in use'); return (await presentMessages([dup], v))[0]!; }
  const conv = (await Conversation.findById(id).lean())!;
  if (conv.type === 'direct') {
    const other = conv.directKey!.split(':').find((x) => x !== me)!;
    if (v.blocked.has(other)) throw forbidden('You cannot message this account', 'blocked');
    if (!(await Profile.exists({ _id: other, active: true }))) throw forbidden('This account is not available', 'recipient_unavailable');
    // Until a request is accepted, the sender is limited to a few messages.
    const theirs = await ConversationMember.findOne({ conversationId: id, userId: other }).lean();
    if (theirs?.state === 'request' && conv.lastSeq >= 3) throw forbidden('Wait for them to accept your message request', 'request_pending');
  }
  if (b.replyToId && !(await Message.exists({ _id: b.replyToId, conversationId: id }))) throw badRequest('The message you are replying to is gone');
  if (b.sharedPostId && !(await presentByIds([b.sharedPostId], v)).length) throw notFound('This post is not available');
  if (mine.state === 'request') await acceptRequest(id, me);
  const { lastSeq: seq } = (await Conversation.findByIdAndUpdate(id, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean())!;
  let doc: MsgDoc;
  try { doc = (await Message.create({ conversationId: id, senderId: me, seq, clientId: b.clientId, text: b.text, replyToId: b.replyToId ?? null, sharedPostId: b.sharedPostId ?? null })).toObject() as MsgDoc; }
  catch (e) { if (!isDuplicate(e)) throw e; return (await presentMessages([(await Message.findOne({ senderId: me, clientId: b.clientId }).lean())!], v))[0]!; }
  await Promise.all([
    Conversation.updateOne({ _id: id, lastSeq: seq }, { lastMessageId: doc._id }), ConversationMember.updateMany({ conversationId: id, state: { $ne: 'left' } }, { activityAt: doc.createdAt }),
    ConversationMember.updateOne({ conversationId: id, userId: me }, { $max: { lastReadSeq: seq, lastDeliveredSeq: seq } }),
  ]);
  await broadcast('message:new', doc);
  return (await presentMessages([doc], v))[0]!;
}
export async function listMessages(id: string, me: string, q: { before?: number; after?: number; limit: number }) {
  await membership(id, me);
  const newer = q.after !== undefined;
  const rows = await Message.find({ conversationId: id, ...(newer ? { seq: { $gt: q.after } } : q.before !== undefined ? { seq: { $lt: q.before } } : {}) }).sort({ seq: newer ? 1 : -1 }).limit(q.limit + 1).lean();
  const page = rows.slice(0, q.limit);
  return { items: await presentMessages(page, await loadViewer(me)), nextCursor: rows.length > q.limit ? String(page[page.length - 1]!.seq) : null };
}
async function own(messageId: string, me: string) {
  const m = await Message.findById(messageId).lean();
  if (!m || m.deletedAt) throw notFound('That message is gone');
  await membership(String(m.conversationId), me);
  if (String(m.senderId) !== me) throw forbidden('You can only change your own messages');
  return m;
}
export async function editMessage(messageId: string, me: string, text: string) {
  const m = await own(messageId, me);
  if (Date.now() - +m.createdAt > 36e5) throw badRequest('Messages can be edited for one hour', 'edit_window');
  const n = (await Message.findByIdAndUpdate(messageId, { text, editedAt: new Date() }, { returnDocument: 'after' }).lean())!;
  await broadcast('message:updated', n);
  return (await presentMessages([n], await loadViewer(me)))[0]!;
}
export async function deleteMessage(messageId: string, me: string) {
  await own(messageId, me);
  await broadcast('message:updated', (await Message.findByIdAndUpdate(messageId, { text: '', sharedPostId: null, replyToId: null, deletedAt: new Date() }, { returnDocument: 'after' }).lean())!);
}
export async function markSeq(id: string, me: string, seq: number, kind: 'read' | 'delivered') {
  const m = await membership(id, me);
  const c = (await Conversation.findById(id, 'lastSeq').lean())!, s = Math.min(seq, c.lastSeq);
  const n = (await ConversationMember.findByIdAndUpdate(m._id, { $max: kind === 'read' ? { lastReadSeq: s, lastDeliveredSeq: s } : { lastDeliveredSeq: s } }, { returnDocument: 'after' }).lean())!;
  // Reading a request does not tell the sender.
  if (m.state === 'active' && (n.lastReadSeq !== m.lastReadSeq || n.lastDeliveredSeq !== m.lastDeliveredSeq)) toConversation(id, 'receipt', { conversationId: id, userId: me, lastReadSeq: n.lastReadSeq, lastDeliveredSeq: n.lastDeliveredSeq });
}
export async function unreadTotal(me: string) {
  const r = await ConversationMember.aggregate<{ n: number }>([
    { $match: { userId: (await Profile.findById(me, '_id').lean())!._id, state: 'active', muted: false, archived: false } }, { $lookup: { from: 'conversations', localField: 'conversationId', foreignField: '_id', as: 'c' } },
    { $match: { $expr: { $gt: [{ $first: '$c.lastSeq' }, '$lastReadSeq'] } } }, { $count: 'n' },
  ]);
  return r[0]?.n ?? 0;
}
