import type { StoryGroup, StoryReaction, Story as StoryDto } from '@vybex/shared';
import { LIMITS } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { CloseFriend, Media, Story, StoryView } from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { createConversation, sendMessage } from './chat.js';
import { deleteMedia } from './media.js';
import { cards, mediaDto } from './present.js';
import type { Viewer } from './viewer.js';
type Doc = NonNullable<Awaited<ReturnType<typeof load>>>;
const load = (id: string) => Story.findById(id).lean();
export async function addStory(me: string, b: { mediaId: string; caption: string; audience: 'followers' | 'close' }) {
  const expiresAt = new Date(Date.now() + LIMITS.storyHours * 36e5);
  const m = await Media.findOneAndUpdate({ _id: b.mediaId, ownerId: me, type: { $in: ['image', 'video'] }, isPrivate: true, inUse: false, status: { $ne: 'failed' } }, { inUse: true, expiresAt }).lean();
  if (!m) throw badRequest('Upload the photo or video again', 'media_missing');
  const s = await Story.create({ userId: me, ...b, expiresAt });
  return (await present([s.toObject()], me))[0]!;
}
async function present(rows: Doc[], me: string): Promise<StoryDto[]> {
  const [media, seen] = await Promise.all([Media.find({ _id: { $in: rows.map((r) => r.mediaId) } }).lean(), StoryView.find({ storyId: { $in: rows.map((r) => r._id) }, userId: me }).lean()]);
  const mm = new Map(media.map((m) => [String(m._id), m])), sm = new Map(seen.map((s) => [String(s.storyId), s]));
  return rows.flatMap((r) => { const m = mm.get(String(r.mediaId)), mine = String(r.userId) === me; if (!m || m.status === 'failed' || (m.status !== 'ready' && !mine)) return []; const s = sm.get(String(r._id)); return [{ id: String(r._id), media: mediaDto(m), caption: r.caption, audience: r.audience, createdAt: r.createdAt.toISOString(), expiresAt: r.expiresAt.toISOString(), seen: mine || Boolean(s), myReaction: (s?.reaction ?? null) as StoryReaction | null, views: mine ? r.views : null }]; });
}
const live = () => ({ expiresAt: { $gt: new Date() } });
export async function tray(v: Viewer): Promise<{ items: StoryGroup[] }> {
  const me = v.id!, close = (await CloseFriend.find({ to: me }, 'from').lean()).map((c) => String(c.from)), people = [...v.following].filter((x) => !v.muted.has(x) && !v.blocked.has(x));
  const rows = await Story.find({ ...live(), $or: [{ userId: me }, { userId: { $in: people }, audience: 'followers' }, { userId: { $in: people.filter((p) => close.includes(p)) }, audience: 'close' }] }).sort({ _id: 1 }).limit(500).lean();
  const [dto, c] = await Promise.all([present(rows, me), cards(rows.map((r) => r.userId))]), owner = new Map(rows.map((r) => [String(r._id), String(r.userId)])), by = new Map<string, StoryDto[]>();
  for (const s of dto) { const o = owner.get(s.id)!; by.set(o, [...(by.get(o) ?? []), s]); }
  const items = [...by].map(([id, stories]) => ({ user: c.get(id)!, isMe: id === me, allSeen: stories.every((s) => s.seen), stories })).filter((g) => g.user.id);
  const last = (g: StoryGroup) => g.stories[g.stories.length - 1]!.createdAt;
  return { items: items.sort((a, b) => Number(b.isMe) - Number(a.isMe) || Number(a.allSeen) - Number(b.allSeen) || last(b).localeCompare(last(a))) };
}
async function visible(id: string, v: Viewer) {
  const s = await Story.findOne({ _id: id, ...live() }).lean(), o = s ? String(s.userId) : '';
  if (!s || (o !== v.id && (!v.following.has(o) || v.blocked.has(o) || (s.audience === 'close' && !(await CloseFriend.exists({ from: o, to: v.id! })))))) throw notFound('This story is gone');
  return s;
}
export async function see(id: string, v: Viewer, reaction?: StoryReaction | null) {
  const s = await visible(id, v); if (String(s.userId) === v.id) return;
  try { await StoryView.create({ storyId: id, userId: v.id!, reaction: reaction ?? null }); await Story.updateOne({ _id: id }, { $inc: { views: 1 } }); }
  catch (e) { if (!isDuplicate(e)) throw e; if (reaction !== undefined) await StoryView.updateOne({ storyId: id, userId: v.id! }, { reaction }); }
}
export async function viewers(id: string, me: string) {
  if (!(await Story.exists({ _id: id, userId: me }))) throw notFound('This story is gone');
  const r = await StoryView.find({ storyId: id }).sort({ _id: -1 }).limit(500).lean(), c = await cards(r.map((x) => x.userId));
  return { items: r.map((x) => ({ user: c.get(String(x.userId))!, reaction: x.reaction ?? null })).filter((x) => x.user.id) };
}
export async function reply(id: string, v: Viewer, b: { text: string; clientId: string }) {
  const s = await visible(id, v); if (String(s.userId) === v.id) throw forbidden('This is your own story');
  const c = await createConversation(v.id!, [String(s.userId)]); return sendMessage(c.id, v.id!, { ...b, fromStory: true });
}
export async function removeStory(id: string, me: string) { const s = await Story.findOneAndDelete({ _id: id, userId: me }).lean(); if (!s) throw notFound('This story is gone'); await Promise.all([StoryView.deleteMany({ storyId: id }), deleteMedia([s.mediaId])]); }
