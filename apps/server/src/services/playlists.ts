import type { Playlist as Dto } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { Media, Playlist, PlaylistItem, Post, WatchHistory } from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { visiblePost } from './posts.js';
import { cards, presentByIds } from './present.js';
import type { Viewer } from './viewer.js';
type Doc = NonNullable<Awaited<ReturnType<typeof find>>>;
const find = (id: string) => Playlist.findById(id).lean();
async function present(rows: Doc[], me: string): Promise<Dto[]> {
  const c = await cards(rows.map((r) => r.userId));
  return Promise.all(rows.map(async (r) => { const i = await PlaylistItem.findOne({ playlistId: r._id }).sort({ _id: 1 }).lean(), p = i && (await Post.findOne({ _id: i.postId, audience: 'public', status: 'active' }, 'mediaIds').lean()), m = p?.mediaIds[0] ? await Media.findById(p.mediaIds[0], 'thumbUrl').lean() : null; return { id: String(r._id), title: r.title, isPublic: r.isPublic, items: r.items, owner: c.get(String(r.userId))!, isMine: String(r.userId) === me, cover: m?.thumbUrl ?? null }; }));
}
export const listOf = async (userId: string, me: string) => ({ items: await present(await Playlist.find({ userId, ...(userId === me ? {} : { isPublic: true }) }).sort({ _id: -1 }).limit(100).lean(), me) });
export async function create(me: string, b: { title: string; isPublic: boolean }) { if ((await Playlist.countDocuments({ userId: me })) >= 100) throw forbidden('You can have up to 100 playlists'); return (await present([(await Playlist.create({ userId: me, ...b })).toObject()], me))[0]!; }
async function visible(id: string, v: Viewer) { const p = await find(id); if (!p || v.blocked.has(String(p.userId)) || (!p.isPublic && String(p.userId) !== v.id)) throw notFound('This playlist is not available'); return p; }
export async function get(id: string, v: Viewer) { const p = await visible(id, v), items = await PlaylistItem.find({ playlistId: id }).sort({ _id: 1 }).limit(500).lean(); return { playlist: (await present([p], v.id!))[0]!, items: await presentByIds(items.map((i) => String(i.postId)), v) }; }
const mine = async (id: string, me: string) => { const p = await find(id); if (!p || String(p.userId) !== me) throw notFound('This playlist is not available'); return p; };
export async function setItem(id: string, v: Viewer, postId: string, on: boolean) {
  const p = await mine(id, v.id!);
  if (!on) { if ((await PlaylistItem.deleteOne({ playlistId: id, postId })).deletedCount) await Playlist.updateOne({ _id: id }, { $inc: { items: -1 } }); return; }
  if (!['video', 'short'].includes((await visiblePost(postId, v)).kind)) throw badRequest('Playlists hold videos and Shorts');
  if (p.items >= 500) throw badRequest('This playlist is full');
  try { await PlaylistItem.create({ playlistId: id, postId }); await Playlist.updateOne({ _id: id }, { $inc: { items: 1 } }); } catch (e) { if (!isDuplicate(e)) throw e; }
}
export async function remove(id: string, me: string) { await mine(id, me); await PlaylistItem.deleteMany({ playlistId: id }); await Playlist.deleteOne({ _id: id }); }
export async function watched(v: Viewer, postId: string, positionMs: number) { await visiblePost(postId, v); await WatchHistory.updateOne({ userId: v.id!, postId }, { positionMs, watchedAt: new Date() }, { upsert: true }); }
export async function history(v: Viewer) { const r = await WatchHistory.find({ userId: v.id! }).sort({ watchedAt: -1 }).limit(100).lean(), at = new Map(r.map((x) => [String(x.postId), x.positionMs])); return { items: (await presentByIds(r.map((x) => String(x.postId)), v)).map((post) => ({ id: post.id, post, positionMs: at.get(post.id) ?? 0 })) }; }
export const clearHistory = (me: string) => WatchHistory.deleteMany({ userId: me }).then(() => undefined);
