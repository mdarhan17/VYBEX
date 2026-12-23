import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import { VYBE_MODES } from '@vybex/shared';
import type { feedQuery, memeQuery } from '@vybex/validation';
import { Engagement, HiddenPost, Post, Profile } from '../models/index.js';
import { redis } from '../config/redis.js';
import { badRequest } from '../utils/errors.js';
import { before, oid, paginate } from '../utils/cursor.js';
import { presentByIds, presentPosts } from './present.js';
import type { Viewer } from './viewer.js';

const LIVE = { status: 'active' as const, hidden: false };
const POOL = 600, SNAPSHOT_SEC = 900;
type Filter = Record<string, unknown>;
async function baseFilter(v: Viewer): Promise<Filter> {
  const hidden = v.id ? await HiddenPost.find({ userId: v.id }, 'postId').lean() : [];
  return { ...LIVE, repostOf: null, authorId: { $nin: [...v.blocked, ...v.muted].map(oid) }, ...(hidden.length ? { _id: { $nin: hidden.map((h) => h.postId) } } : {}) };
}
const audience = (v: Viewer): Filter => ({ $or: [{ audience: 'public' }, { audience: 'community', communityId: { $in: [...v.communities].map(oid) } }, { audience: 'followers', authorId: { $in: [...v.following, ...(v.id ? [v.id] : [])].map(oid) } }] });

/**
 * Ranked feeds save their order for 15 minutes, so scrolling never repeats or skips posts while scores change.
 * Cursor format: `<snapshot id>.<position>`.
 */
async function snapshotPage(owner: string, cursor: string | undefined, limit: number, v: Viewer, rank: () => Promise<string[]>) {
  let snap: string, at = 0, ids: string[];
  if (cursor) {
    const m = /^([0-9a-f]{16})\.(\d{1,5})$/.exec(cursor);
    if (!m) throw badRequest('Invalid cursor');
    snap = m[1]!; at = Number(m[2]);
    ids = await redis.lrange(`feed:${owner}:${snap}`, at, at + limit);
    if (!ids.length) return { items: [], nextCursor: null };
  } else {
    const all = await rank();
    snap = randomBytes(8).toString('hex');
    if (all.length > limit) await redis.multi().rpush(`feed:${owner}:${snap}`, ...all).expire(`feed:${owner}:${snap}`, SNAPSHOT_SEC).exec();
    ids = all.slice(0, limit + 1);
  }
  return { items: await presentByIds(ids.slice(0, limit), v), nextCursor: ids.length > limit ? `${snap}.${at + limit}` : null };
}
interface Candidate { _id: unknown; authorId: unknown; topics: string[]; createdAt: Date; counts?: { likes: number; comments: number; reposts: number; views: number } | null }
const FIELDS = 'authorId topics createdAt counts';
const engagement = (c: Candidate) => (c.counts ? c.counts.likes + 2 * c.counts.comments + 3 * c.counts.reposts + 0.05 * c.counts.views : 0);
const hours = (c: Candidate) => (Date.now() - +c.createdAt) / 36e5;
/** Engagement that fades with age. */
const hot = (c: Candidate) => (engagement(c) + 1) / (hours(c) + 2) ** 1.4;

/** Interests picked in onboarding, plus topics the person has recently engaged with. Skipped when personalization is off. */
async function taste(v: Viewer) {
  const w = new Map<string, number>(), seen = new Set<string>();
  if (!v.id) return { w, seen };
  const me = await Profile.findById(v.id, 'interests privacy').lean();
  const rows = await Engagement.find({ userId: v.id }, 'postId topics weight').sort({ _id: -1 }).limit(500).lean();
  rows.forEach((r) => seen.add(String(r.postId)));
  if (me?.privacy?.personalization === false) return { w, seen };
  me?.interests.forEach((i) => w.set(i, 1));
  for (const r of rows) for (const t of r.topics) w.set(t, Math.min(2, (w.get(t) ?? 0) + r.weight * 0.08));
  return { w, seen };
}
function personalScore(c: Candidate, v: Viewer, t: Awaited<ReturnType<typeof taste>>) {
  const match = c.topics.reduce((s, x) => s + (t.w.get(x) ?? 0), 0) / Math.max(1, c.topics.length);
  const base = Math.exp(-hours(c) / 48) * 2 + Math.log1p(engagement(c)) * 0.5 + match * 1.4 + (v.following.has(String(c.authorId)) ? 0.9 : 0);
  return base * (t.seen.has(String(c._id)) ? 0.45 : 1);
}
/** Highest score first, but each further post by the same author counts for less. */
export function diversify(list: { id: string; author: string; score: number }[]) {
  const n = new Map<string, number>();
  return [...list].sort((a, b) => b.score - a.score).map((x) => { const k = n.get(x.author) ?? 0; n.set(x.author, k + 1); return { id: x.id, s: x.score * 0.72 ** k }; }).sort((a, b) => b.s - a.s).map((x) => x.id);
}
async function ranked(filter: Filter, v: Viewer, how: 'personal' | 'hot') {
  const pool = (await Post.find(filter, FIELDS).sort({ _id: -1 }).limit(POOL).lean()) as unknown as Candidate[];
  const t = how === 'personal' ? await taste(v) : null;
  return diversify(pool.map((c) => ({ id: String(c._id), author: String(c.authorId), score: t ? personalScore(c, v, t) : hot(c) })));
}
export async function homeFeed(q: z.output<typeof feedQuery>, v: Viewer) {
  const owner = `${v.id}:${q.tab}:${q.mode}`;
  if (q.tab === 'following') {
    const b = await baseFilter(v), skip = b._id as object | undefined;
    const cur = before(q.cursor)._id;
    const rows = await Post.find({ ...LIVE, authorId: { $in: [...v.following, v.id!].filter((x) => !v.muted.has(x)).map(oid) }, ...(cur || skip ? { _id: { ...cur, ...skip } } : {}) }).sort({ _id: -1 }).limit(q.limit + 1).lean();
    const p = paginate(rows, q.limit);
    const seen = new Set<string>();
    return { items: (await presentPosts(p.rows, v)).filter((x) => !seen.has(x.id) && seen.add(x.id)), nextCursor: p.nextCursor };
  }
  return snapshotPage(owner, q.cursor, q.limit, v, async () => {
    const and: Filter[] = [await baseFilter(v), audience(v)];
    if (q.tab === 'videos') and.push({ kind: { $in: ['video', 'short'] } });
    if (q.tab === 'discussions') and.push({ kind: { $in: ['text', 'poll'] } });
    if (q.tab === 'trending') return ranked({ $and: [...and, { createdAt: { $gt: new Date(Date.now() - 14 * 864e5) } }] }, v, 'hot');
    const topics = VYBE_MODES[q.mode].topics;
    if (topics) and.push({ topics: { $in: [...topics] } });
    if (q.mode === 'social') and.push({ authorId: { $in: [...v.following].map(oid) } });
    if (q.mode === 'explore') and.push({ authorId: { $nin: [...v.following, v.id!].map(oid) } });
    if (q.mode === 'local') and.push({ country: (await Profile.findById(v.id, 'country').lean())?.country ?? '-' });
    return ranked({ $and: and }, v, 'personal');
  });
}
export async function memeFeed(q: z.output<typeof memeQuery>, v: Viewer) {
  const make = async (): Promise<Filter> => ({ $and: [await baseFilter(v), audience(v), { kind: 'meme' }, ...(q.category ? [{ memeCategory: q.category }] : []), ...(q.country ? [{ country: q.country }] : [])] });
  if (q.sort === 'fresh') {
    const p = paginate(await Post.find({ $and: [await make(), before(q.cursor)] }).sort({ _id: -1 }).limit(q.limit + 1).lean(), q.limit);
    return { items: await presentPosts(p.rows, v), nextCursor: p.nextCursor };
  }
  return snapshotPage(`${v.id}:meme:${q.sort}:${q.category ?? ''}:${q.country ?? ''}`, q.cursor, q.limit, v, async () => ranked(await make(), v, q.sort === 'hot' ? 'hot' : 'personal'));
}
export const shortsFeed = (q: { cursor?: string; limit: number }, v: Viewer) =>
  snapshotPage(`${v.id}:shorts`, q.cursor, q.limit, v, async () => ranked({ $and: [await baseFilter(v), audience(v), { kind: 'short' }] }, v, 'personal'));
/** The strongest meme of the last 24 hours, or null when none has any engagement. */
export async function memeOfTheDay(v: Viewer) {
  const rows = (await Post.find({ $and: [await baseFilter(v), { audience: 'public', kind: 'meme', createdAt: { $gt: new Date(Date.now() - 864e5) } }] }, FIELDS).limit(POOL).lean()) as unknown as Candidate[];
  const best = rows.filter((r) => engagement(r) > 0).sort((a, b) => engagement(b) - engagement(a))[0];
  return { post: best ? (await presentByIds([String(best._id)], v))[0] ?? null : null };
}
export async function filteredFeed(filter: Filter, q: { cursor?: string; limit: number }, v: Viewer) {
  const p = paginate(await Post.find({ $and: [filter, before(q.cursor)] }).sort({ _id: -1 }).limit(q.limit + 1).lean(), q.limit);
  return { items: await presentPosts(p.rows, v), nextCursor: p.nextCursor };
}
export const publicFilter = async (v: Viewer) => ({ $and: [await baseFilter(v), audience(v)] });
