import { Hashtag, Post, Profile } from '../models/index.js';
import { before, escapeRegex, oid, paginate } from '../utils/cursor.js';
import { publicFilter } from './feed.js';
import { card, presentPosts } from './present.js';
import { followState, type Viewer } from './viewer.js';
const clean = (q: string) => q.trim().toLowerCase().replace(/^[#@]/, '');
const notBlocked = (v: Viewer) => ({ active: true, _id: { $nin: [...v.blocked].map(oid) } });
async function people(term: string, v: Viewer, limit: number) {
  const s = clean(term); if (!s) return [];
  const prefix = await Profile.find({ ...notBlocked(v), username: { $regex: `^${escapeRegex(s)}` } }).sort({ 'counts.followers': -1 }).limit(limit).lean();
  const rest = prefix.length < limit ? await Profile.find({ $and: [notBlocked(v), { $text: { $search: s } }, { _id: { $nin: prefix.map((p) => p._id) } }] }).limit(limit - prefix.length).lean() : [];
  return [...prefix, ...rest].map((p) => ({ ...card(p), bio: p.bio, followers: p.counts!.followers, followState: followState(v, String(p._id)), isMe: String(p._id) === v.id }));
}
const tags = async (term: string, limit: number) => { const s = clean(term); return s ? (await Hashtag.find({ tag: { $regex: `^${escapeRegex(s)}` }, blocked: false, posts: { $gt: 0 } }).sort({ posts: -1 }).limit(limit).lean()).map((h) => ({ tag: h.tag, posts: h.posts })) : []; };
export async function suggest(q: string, v: Viewer) { const [p, t] = await Promise.all([people(q, v, 5), tags(q, 5)]); return { people: p, tags: t }; }
export async function search(q: { q: string; type: 'people' | 'posts' | 'memes' | 'shorts' | 'tags'; cursor?: string; limit: number }, v: Viewer) {
  if (q.type === 'people') return { items: await people(q.q, v, q.limit), nextCursor: null };
  if (q.type === 'tags') return { items: await tags(q.q, q.limit), nextCursor: null };
  const s = clean(q.q);
  const kind = q.type === 'memes' ? { kind: 'meme' as const } : q.type === 'shorts' ? { kind: 'short' as const } : {};
  const rows = s ? await Post.find({ $and: [{ $text: { $search: s } }, await publicFilter(v), kind, before(q.cursor)] }).sort({ _id: -1 }).limit(q.limit + 1).lean() : [];
  const p = paginate(rows, q.limit);
  return { items: await presentPosts(p.rows, v), nextCursor: p.nextCursor };
}
