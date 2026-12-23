import type { Community as Dto } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { Community, CommunityMember, Post } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { after, escapeRegex, paginate } from '../utils/cursor.js';
import { notify } from './notify.js';
import { removePost } from './posts.js';
import { cards } from './present.js';
type Doc = NonNullable<Awaited<ReturnType<typeof bySlug>>>;
const bySlug = (slug: string) => Community.findOne({ slug }).lean();
async function present(rows: Doc[], me: string): Promise<Dto[]> {
  const m = new Map((await CommunityMember.find({ userId: me, communityId: { $in: rows.map((r) => r._id) } }).lean()).map((x) => [String(x.communityId), x]));
  return rows.map((r) => { const x = m.get(String(r._id)); return { id: String(r._id), slug: r.slug, name: r.name, description: r.description, rules: r.rules, isPrivate: r.isPrivate, members: r.members, posts: r.posts, role: x?.state === 'active' ? x.role : null, requested: x?.state === 'requested', isDemo: r.isDemo }; });
}
export async function createCommunity(me: string, b: { name: string; slug: string; description: string; rules: string[]; isPrivate: boolean }) {
  if ((await Community.countDocuments({ ownerId: me })) >= 10) throw forbidden('You can own up to 10 communities');
  try { const c = await Community.create({ ...b, ownerId: me, members: 1 }); await CommunityMember.create({ communityId: c._id, userId: me, role: 'owner' }); return (await present([c.toObject()], me))[0]!; }
  catch (e) { if (isDuplicate(e)) throw conflict('That address is taken', 'slug_taken'); throw e; }
}
export async function listCommunities(me: string, q: string) {
  const mine = (await CommunityMember.find({ userId: me, state: 'active' }).sort({ _id: -1 }).limit(100).lean()).map((m) => m.communityId), rx = { $regex: escapeRegex(q), $options: 'i' };
  const [a, b] = await Promise.all([q ? [] : Community.find({ _id: { $in: mine } }).sort({ updatedAt: -1 }).lean(), Community.find(q ? { $or: [{ name: rx }, { slug: rx }] } : { _id: { $nin: mine } }).sort({ members: -1 }).limit(30).lean()]);
  return { mine: await present(a, me), discover: await present(b, me) };
}
export async function getCommunity(slug: string, me: string) { const c = await bySlug(slug); if (!c) throw notFound('This community does not exist'); return (await present([c], me))[0]!; }
const need = async (slug: string, me: string, roles: string[]) => { const c = await bySlug(slug); if (!c) throw notFound('This community does not exist'); const m = await CommunityMember.findOne({ communityId: c._id, userId: me, state: 'active' }).lean(); if (!m || !roles.includes(m.role)) throw forbidden('Only the owner or moderators can do this'); return { c, m }; };
export async function updateCommunity(slug: string, me: string, b: { name?: string; description?: string; rules?: string[] }) { const { c } = await need(slug, me, ['owner']); await Community.updateOne({ _id: c._id }, { $set: b }); return getCommunity(slug, me); }
export async function join(slug: string, me: string) {
  const c = await bySlug(slug); if (!c) throw notFound('This community does not exist');
  const old = await CommunityMember.findOne({ communityId: c._id, userId: me }).lean();
  if (old?.state === 'banned') throw forbidden('You cannot join this community', 'banned');
  if (!old) {
    try { await CommunityMember.create({ communityId: c._id, userId: me, state: c.isPrivate ? 'requested' : 'active' }); if (!c.isPrivate) await Community.updateOne({ _id: c._id }, { $inc: { members: 1 } }); } catch (e) { if (!isDuplicate(e)) throw e; }
    if (c.isPrivate) await notify({ userId: String(c.ownerId), actorId: me, type: 'community', text: `asked to join ${c.name}`, once: `${c._id}:${me}` });
  }
  return getCommunity(slug, me);
}
/** When the owner leaves, a moderator or the longest member takes over. An empty community is deleted. */
export async function leaveCommunity(communityId: string, me: string) {
  const m = await CommunityMember.findOneAndDelete({ communityId, userId: me, state: { $ne: 'banned' } }).lean();
  if (m?.state !== 'active') return;
  await Community.updateOne({ _id: communityId }, { $inc: { members: -1 } });
  if (m.role !== 'owner') return;
  const active = { communityId, state: 'active' as const }, next = (await CommunityMember.findOne({ ...active, role: 'moderator' }).sort({ _id: 1 }).lean()) ?? (await CommunityMember.findOne(active).sort({ _id: 1 }).lean());
  if (next) { await CommunityMember.updateOne({ _id: next._id }, { role: 'owner' }); await Community.updateOne({ _id: communityId }, { ownerId: next.userId }); return; }
  for (const p of await Post.find({ communityId, status: { $ne: 'removed' } }, '_id').lean()) await removePost(String(p._id));
  await CommunityMember.deleteMany({ communityId }); await Community.deleteOne({ _id: communityId });
}
export async function leave(slug: string, me: string) { const c = await bySlug(slug); if (!c) throw notFound('This community does not exist'); await leaveCommunity(String(c._id), me); }
export async function members(slug: string, me: string, state: 'active' | 'requested' | 'banned', q: { cursor?: string; limit: number }) {
  const c = await getCommunity(slug, me);
  if (state !== 'active') await need(slug, me, ['owner', 'moderator']); else if (c.isPrivate && !c.role) throw forbidden('Join this community to see its members');
  const p = paginate(await CommunityMember.find({ communityId: c.id, state, ...after(q.cursor) }).sort({ _id: 1 }).limit(q.limit + 1).lean(), q.limit), k = await cards(p.rows.map((r) => r.userId));
  return { items: p.rows.map((r) => ({ ...k.get(String(r.userId))!, role: r.role })).filter((x) => x.id), nextCursor: p.nextCursor };
}
export async function manage(slug: string, me: string, userId: string, action: 'approve' | 'remove' | 'ban' | 'unban' | 'make_moderator' | 'remove_moderator') {
  const { c, m } = await need(slug, me, action.includes('moderator') ? ['owner'] : ['owner', 'moderator']), t = await CommunityMember.findOne({ communityId: c._id, userId }).lean();
  if (!t) throw notFound('This person is not in the community');
  if (userId === me || t.role === 'owner' || (t.role === 'moderator' && m.role !== 'owner')) throw forbidden('You cannot do this to that person');
  const f = { _id: t._id, state: t.state }, by = (n: number) => Community.updateOne({ _id: c._id }, { $inc: { members: n } });
  if (action === 'approve') { if (t.state !== 'requested') throw badRequest('That request was already handled'); if ((await CommunityMember.updateOne(f, { state: 'active' })).modifiedCount) { await by(1); await notify({ userId, actorId: me, type: 'community', text: `approved your request to join ${c.name}`, once: `ok:${c._id}` }); } }
  else if (action === 'remove') { if (t.state === 'banned') throw badRequest('Lift the ban instead'); if ((await CommunityMember.deleteOne(f)).deletedCount && t.state === 'active') await by(-1); }
  else if (action === 'ban') { if ((await CommunityMember.updateOne(f, { state: 'banned', role: 'member' })).modifiedCount && t.state === 'active') await by(-1); }
  else if (action === 'unban') { if (t.state === 'banned') await CommunityMember.deleteOne(f); }
  else { if (t.state !== 'active') throw badRequest('Approve this person first'); await CommunityMember.updateOne(f, { role: action === 'make_moderator' ? 'moderator' : 'member' }); }
}
export async function removeCommunityPost(slug: string, me: string, postId: string) { const { c } = await need(slug, me, ['owner', 'moderator']), p = await Post.findOne({ _id: postId, communityId: c._id, status: { $ne: 'removed' } }).lean(); if (!p) throw notFound('That post is gone'); await removePost(postId); await notify({ userId: String(p.authorId), actorId: me, type: 'community', text: `removed your post from ${c.name}`, once: postId }); }
/** People ranked by likes on what they posted in this community in the last 30 days. */
export async function leaders(slug: string, me: string) {
  const c = await getCommunity(slug, me); if (c.isPrivate && !c.role) throw forbidden('Join this community to see its leaderboard');
  const r = await Post.aggregate<{ _id: unknown; likes: number; posts: number }>([{ $match: { communityId: (await bySlug(slug))!._id, status: 'active', hidden: false, createdAt: { $gt: new Date(Date.now() - 30 * 864e5) } } }, { $group: { _id: '$authorId', likes: { $sum: '$counts.likes' }, posts: { $sum: 1 } } }, { $sort: { likes: -1, posts: -1 } }, { $limit: 10 }]);
  const k = await cards(r.map((x) => String(x._id))); return { items: r.map((x) => ({ ...k.get(String(x._id))!, likes: x.likes, posts: x.posts })).filter((x) => x.id) };
}
