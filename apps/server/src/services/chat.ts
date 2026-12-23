import { previewOf, type Conversation as ConvDto, type Media as MediaDto, type Message as MsgDto } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { Conversation, ConversationMember, Follow, Media, Message, Profile, Report, Streak } from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { joinConversation, leaveConversation, presence, toConversation, toUser } from '../sockets/hub.js';
import { deleteMedia } from './media.js';
import { cards, mediaDto, presentByIds } from './present.js';
import { privateUrl } from './privateMedia.js';
import { activeProfile, isBlockedPair, loadViewer, type Viewer } from './viewer.js';

type MsgDoc = NonNullable<Awaited<ReturnType<typeof findMsg>>>;
const findMsg = (id: string) => Message.findById(id).lean();
/** Snaps never carry their file here. Older photo messages have no mediaType. */
const parts = (r: MsgDoc, m: MediaDto | undefined) => ({ photo: m && !r.isSnap && !r.deletedAt && m.type === 'image' ? m : null, audio: m && !r.isSnap && !r.deletedAt && m.type === 'audio' ? m : null, snap: r.isSnap && !r.deletedAt ? { type: (r.mediaType ?? 'image') as 'image' | 'video', opened: Boolean(r.openedAt) } : null, fromStory: r.fromStory ?? false });
/** `photos` is false while a chat is still a request, so strangers cannot put pictures in front of someone. */
export async function presentMessages(rows: MsgDoc[], v: Viewer, photos = true): Promise<MsgDto[]> {
  const replies = await Message.find({ _id: { $in: rows.flatMap((r) => (r.replyToId ? [r.replyToId] : [])) } }).lean();
  const [people, posts, media] = await Promise.all([cards([...rows, ...replies].map((r) => r.senderId)), presentByIds(rows.flatMap((r) => (r.sharedPostId ? [String(r.sharedPostId)] : [])), v), Media.find({ _id: { $in: rows.flatMap((r) => (r.mediaId ? [r.mediaId] : [])) } }).lean()]);
  const rm = new Map(replies.map((r) => [String(r._id), r])), pm = new Map(posts.map((p) => [p.id, p])), mm = new Map(media.map((m) => [String(m._id), mediaDto(m)]));
  return rows.map((r) => {
    const q = r.replyToId ? rm.get(String(r.replyToId)) : null;
    return {
      id: String(r._id), clientId: r.clientId, conversationId: String(r.conversationId), seq: r.seq, sender: people.get(String(r.senderId))!, text: r.deletedAt ? '' : r.text,
      replyTo: q && !r.deletedAt ? { id: String(q._id), text: q.deletedAt ? 'Deleted message' : previewOf({ text: q.text.slice(0, 120), photo: q.mediaType === 'image', audio: q.mediaType === 'audio', snap: q.isSnap }), senderName: people.get(String(q.senderId))!.displayName } : null,
      sharedPost: r.sharedPostId && !r.deletedAt ? pm.get(String(r.sharedPostId)) ?? null : null, ...parts(r, photos ? mm.get(String(r.mediaId)) : undefined), deleted: Boolean(r.deletedAt), editedAt: r.editedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
    };
  });
}
export async function membership(conversationId: string, userId: string) {
  const m = await ConversationMember.findOne({ conversationId, userId, state: { $ne: 'left' } }).lean();
  if (!m) throw notFound('This chat is not available');
  return m;
}
const active = (conversationId: string) => ConversationMember.find({ conversationId, state: { $ne: 'left' } }).lean();

const today = () => Math.floor(Date.now() / 864e5);
async function countStreak(key: string, me: string) {
  const other = key.split(':').find((x) => x !== me)!, d = today();
  const s = (await Streak.findOneAndUpdate({ key }, { $set: { [`days.${me}`]: d } }, { upsert: true, returnDocument: 'after' }).lean())!;
  if ((s.days as unknown as Record<string, number>)[other] === d && s.countDay !== d) await Streak.updateOne({ key, countDay: { $ne: d } }, { countDay: d, count: s.countDay === d - 1 ? s.count + 1 : 1 });
}
const preview = (m: MsgDto | undefined, photos: boolean): MsgDto | null => (m ? { ...m, photo: photos ? m.photo : null, audio: photos ? m.audio : null } : null);
export async function presentConversations(ids: string[], v: Viewer): Promise<ConvDto[]> {
  const [convs, members] = await Promise.all([Conversation.find({ _id: { $in: ids } }).lean(), ConversationMember.find({ conversationId: { $in: ids }, state: { $ne: 'left' } }).lean()]);
  const people = await Profile.find({ _id: { $in: members.map((m) => m.userId) } }, 'privacy').lean();
  const shows = new Set(people.filter((p) => p.privacy?.showActivity !== false).map((p) => String(p._id)));
  const [c, online, last] = await Promise.all([cards(members.map((m) => m.userId)), presence.many([...shows].filter((x) => !v.blocked.has(x))), Message.find({ _id: { $in: convs.flatMap((x) => (x.lastMessageId ? [x.lastMessageId] : [])) } }).lean().then((r) => presentMessages(r, v))]);
  const streaks = new Map((await Streak.find({ key: { $in: convs.flatMap((x) => (x.directKey ? [x.directKey] : [])) } }).lean()).map((s) => [s.key, s.countDay >= today() - 1 ? s.count : 0]));
  const cm = new Map(convs.map((x) => [String(x._id), x])), lm = new Map(last.map((l) => [l.id, l]));
  return ids.flatMap((id) => {
    const conv = cm.get(id), mine = members.find((m) => String(m.conversationId) === id && String(m.userId) === v.id);
    if (!conv || !mine) return [];
    const mem = members.filter((m) => String(m.conversationId) === id);
    const other = mem.find((m) => String(m.userId) !== v.id), oc = other ? c.get(String(other.userId))! : null;
    return [{
      id, type: conv.type, title: conv.type === 'direct' ? oc?.displayName ?? 'Unavailable account' : conv.title ?? 'Group', avatarUrl: conv.type === 'direct' ? oc?.avatarUrl ?? null : null,
      members: mem.map((m) => ({ ...c.get(String(m.userId))!, role: m.role, lastReadSeq: m.state === 'request' ? 0 : m.lastReadSeq, lastDeliveredSeq: m.state === 'request' ? 0 : m.lastDeliveredSeq, online: online.has(String(m.userId)) })),
      lastMessage: preview(lm.get(String(conv.lastMessageId)), mine.state === 'active'), unread: Math.max(0, conv.lastSeq - mine.lastReadSeq), muted: mine.muted, archived: mine.archived, request: mine.state === 'request', updatedAt: mine.activityAt.toISOString(), streak: conv.directKey ? streaks.get(conv.directKey) ?? 0 : 0,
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
  if (c.type === 'direct') { await deleteMedia((await Message.find({ conversationId: id, mediaId: { $ne: null } }, 'mediaId').lean()).map((x) => x.mediaId)); await ConversationMember.deleteMany({ conversationId: id }); await Message.deleteMany({ conversationId: id }); await Conversation.deleteOne({ _id: id }); }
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
  await Promise.all(members.map(async (m) => { const id = String(m.userId); const [dto] = await presentMessages([doc], doc.sharedPostId ? await loadViewer(id) : { id, blocked: new Set(), muted: new Set(), following: new Set(), requested: new Set(), communities: new Set() }, m.state === 'active'); toUser(id, event, dto!); }));
}
/** `clientId` makes retries safe: sending the same message twice returns the first copy. */
export async function sendMessage(id: string, me: string, b: { clientId: string; text: string; replyToId?: string; sharedPostId?: string; mediaId?: string; snap?: boolean; fromStory?: boolean }) {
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
    if (theirs?.state === 'request' && b.mediaId) throw forbidden('You can send photos and voice notes after they accept your message request', 'photos_after_accept');
    if (theirs?.state === 'request' && conv.lastSeq >= 3) throw forbidden('Wait for them to accept your message request', 'request_pending');
  }
  if (b.replyToId && !(await Message.exists({ _id: b.replyToId, conversationId: id }))) throw badRequest('The message you are replying to is gone');
  if (b.sharedPostId && !(await presentByIds([b.sharedPostId], v)).length) throw notFound('This post is not available');
  if (b.snap && (conv.type !== 'direct' || !b.mediaId)) throw badRequest('Snaps can be sent to one person at a time');
  const file = b.mediaId ? await Media.findOneAndUpdate({ _id: b.mediaId, ownerId: me, type: { $in: b.snap ? ['image', 'video'] : ['image', 'audio'] }, status: { $ne: 'failed' }, isPrivate: true, inUse: false }, { inUse: true }).lean() : null;
  if (b.mediaId && !file) throw badRequest('Upload the file again', 'media_missing');
  if (mine.state === 'request') await acceptRequest(id, me);
  const { lastSeq: seq } = (await Conversation.findByIdAndUpdate(id, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean())!;
  let doc: MsgDoc;
  try { doc = (await Message.create({ conversationId: id, senderId: me, seq, clientId: b.clientId, text: b.text, replyToId: b.replyToId ?? null, sharedPostId: b.sharedPostId ?? null, mediaId: b.mediaId ?? null, mediaType: file?.type ?? null, isSnap: b.snap ?? false, fromStory: b.fromStory ?? false })).toObject() as MsgDoc; }
  catch (e) { if (!isDuplicate(e)) throw e; return (await presentMessages([(await Message.findOne({ senderId: me, clientId: b.clientId }).lean())!], v))[0]!; }
  await Promise.all([
    Conversation.updateOne({ _id: id, lastSeq: seq }, { lastMessageId: doc._id }), ConversationMember.updateMany({ conversationId: id, state: { $ne: 'left' } }, { activityAt: doc.createdAt }),
    ConversationMember.updateOne({ conversationId: id, userId: me }, { $max: { lastReadSeq: seq, lastDeliveredSeq: seq } }),
  ]);
  // A snap that nobody opens is deleted after 30 days.
  if (b.snap) await Media.updateOne({ _id: b.mediaId }, { expiresAt: new Date(Date.now() + 30 * 864e5) });
  if (b.snap && conv.directKey) await countStreak(conv.directKey, me);
  await broadcast('message:new', doc);
  return (await presentMessages([doc], v))[0]!;
}
const SNAP_SECONDS = 60;
/** Works once, for the person who received it. The file stops working a minute later and is then deleted. */
export async function openSnap(messageId: string, me: string) {
  const m = await Message.findById(messageId).lean();
  if (!m?.isSnap || m.deletedAt || !m.mediaId) throw notFound('This snap is gone');
  if ((await membership(String(m.conversationId), me)).state !== 'active') throw notFound('This snap is gone');
  if (String(m.senderId) === me) throw forbidden('You cannot open a snap that you sent');
  if (!(await Media.exists({ _id: m.mediaId, status: 'ready' }))) throw badRequest('This snap is still being prepared. Try again in a moment.', 'media_processing');
  const n = await Message.findOneAndUpdate({ _id: messageId, openedAt: null }, { openedAt: new Date() }, { returnDocument: 'after' }).lean();
  if (!n) throw forbidden('You already opened this snap', 'snap_opened');
  const f = (await Media.findByIdAndUpdate(m.mediaId, { expiresAt: new Date(Date.now() + SNAP_SECONDS * 1000) }, { returnDocument: 'after' }).lean())!;
  await broadcast('message:updated', n);
  return { ...mediaDto(f), url: privateUrl(String(f._id), 'full', SNAP_SECONDS), thumbUrl: null };
}
export async function listMessages(id: string, me: string, q: { before?: number; after?: number; limit: number }) {
  const mine = await membership(id, me);
  const newer = q.after !== undefined;
  const rows = await Message.find({ conversationId: id, ...(newer ? { seq: { $gt: q.after } } : q.before !== undefined ? { seq: { $lt: q.before } } : {}) }).sort({ seq: newer ? 1 : -1 }).limit(q.limit + 1).lean();
  const page = rows.slice(0, q.limit);
  return { items: await presentMessages(page, await loadViewer(me), mine.state === 'active'), nextCursor: rows.length > q.limit ? String(page[page.length - 1]!.seq) : null };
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
  const m = await own(messageId, me);
  await broadcast('message:updated', (await Message.findByIdAndUpdate(messageId, { text: '', sharedPostId: null, replyToId: null, mediaId: null, deletedAt: new Date() }, { returnDocument: 'after' }).lean())!);
  // A reported photo stays until a moderator has decided.
  if (m.mediaId && !(await Report.exists({ mediaId: m.mediaId, status: 'open' }))) await deleteMedia([m.mediaId]);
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
