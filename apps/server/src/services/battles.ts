import { type Battle, dailyTheme } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { isProd } from '../config/env.js';
import { MemeBattle, MemeVote, Post, Profile, User } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { oid } from '../utils/cursor.js';
import { notify } from './notify.js';
import { visiblePost } from './posts.js';
import { cards, presentPosts } from './present.js';
import { isBlockedPair, type Viewer } from './viewer.js';
type Doc = NonNullable<Awaited<ReturnType<typeof find>>>;
const find = (id: string) => MemeBattle.findById(id).lean();
/** New accounts cannot vote for a day, so nobody can sign up in bulk to swing a battle. */
const MIN_AGE_MS = isProd ? 864e5 : 0;
async function present(rows: Doc[], v: Viewer): Promise<Battle[]> {
  const [c, posts, votes] = await Promise.all([cards(rows.flatMap((r) => [r.aId, r.bId])), Post.find({ _id: { $in: rows.flatMap((r) => [r.aPost, ...(r.bPost ? [r.bPost] : [])]) } }).lean().then((p) => presentPosts(p, v)), MemeVote.find({ battleId: { $in: rows.map((r) => r._id) }, userId: v.id! }).lean()]);
  const pm = new Map(posts.map((p) => [p.id, p])), vm = new Map(votes.map((x) => [String(x.battleId), x.choice]));
  return rows.map((r) => {
    const my = vm.get(String(r._id)) ?? null, player = [String(r.aId), String(r.bId)].includes(v.id!), over = r.status === 'done' || (r.endsAt !== null && r.endsAt !== undefined && +r.endsAt < Date.now()), show = over || Boolean(my) || player;
    // Votes stay hidden until you have voted, so the crowd does not steer the result.
    return { id: String(r._id), theme: r.theme, status: r.status, a: { user: c.get(String(r.aId))!, post: pm.get(String(r.aPost)) ?? null, votes: show ? r.votesA : null }, b: { user: c.get(String(r.bId))!, post: r.bPost ? pm.get(String(r.bPost)) ?? null : null, votes: show ? r.votesB : null }, myVote: my, canVote: r.status === 'open' && !over && !player && !my, winner: r.winner ?? null, endsAt: r.endsAt?.toISOString() ?? null, hours: r.hours, createdAt: r.createdAt.toISOString() };
  });
}
const ownMeme = async (id: string, v: Viewer) => { const p = await visiblePost(id, v); if (String(p.authorId) !== v.id || p.kind !== 'meme' || p.audience !== 'public') throw badRequest('Choose one of your own public memes'); return p; };
export async function challenge(v: Viewer, b: { opponent: string; postId: string; theme: string; hours: number }) {
  const o = await Profile.findOne({ username: b.opponent, active: true }).lean(), me = v.id!;
  if (!o || (await isBlockedPair(me, String(o._id)))) throw notFound('That account is not available');
  if (String(o._id) === me) throw badRequest('Challenge someone else');
  await ownMeme(b.postId, v);
  if (await MemeBattle.exists({ aId: me, bId: o._id, status: 'invited' })) throw conflict('You already challenged this person. Wait for their answer.');
  const d = await MemeBattle.create({ aId: me, bId: o._id, aPost: b.postId, theme: b.theme, hours: b.hours });
  await notify({ userId: String(o._id), actorId: me, type: 'battle', text: `challenged you: ${b.theme}`, once: String(d._id) });
  return (await present([d.toObject()], v))[0]!;
}
export async function answer(id: string, v: Viewer, postId: string | null) {
  if (postId) await ownMeme(postId, v);
  const b = await find(id); if (!b || String(b.bId) !== v.id) throw notFound('That challenge is gone');
  const n = await MemeBattle.findOneAndUpdate({ _id: id, status: 'invited' }, postId ? { status: 'open', bPost: postId, endsAt: new Date(Date.now() + b.hours * 36e5) } : { status: 'declined' }, { returnDocument: 'after' }).lean();
  if (!n) throw conflict('You already answered this challenge');
  await notify({ userId: String(b.aId), actorId: v.id!, type: 'battle', text: postId ? `accepted your challenge: ${b.theme}` : `declined your challenge: ${b.theme}`, once: `${id}:answer` });
  return (await present([n], v))[0]!;
}
export async function vote(id: string, v: Viewer, choice: 'a' | 'b') {
  const b = await find(id), me = v.id!; if (!b) throw notFound('That battle is gone');
  if (b.status !== 'open' || +b.endsAt! < Date.now()) throw badRequest('Voting has ended', 'battle_closed');
  if ([String(b.aId), String(b.bId)].includes(me)) throw forbidden('You cannot vote in your own battle');
  if (Date.now() - +(await User.findById(me, 'createdAt').lean())!.createdAt < MIN_AGE_MS) throw forbidden('New accounts can vote after one day', 'account_too_new');
  try { await MemeVote.create({ battleId: id, userId: me, choice }); } catch (e) { if (isDuplicate(e)) throw conflict('You already voted'); throw e; }
  return (await present([(await MemeBattle.findByIdAndUpdate(id, { $inc: choice === 'a' ? { votesA: 1 } : { votesB: 1 } }, { returnDocument: 'after' }).lean())!], v))[0]!;
}
export async function listBattles(v: Viewer) {
  const me = oid(v.id!), hide = [...v.blocked].map(oid), clear = { aId: { $nin: hide }, bId: { $nin: hide } };
  const [invites, open, done] = await Promise.all([MemeBattle.find({ status: 'invited', $or: [{ aId: me }, { bId: me }] }).sort({ _id: -1 }).limit(20).lean(), MemeBattle.find({ status: 'open', endsAt: { $gt: new Date() }, ...clear }).sort({ _id: -1 }).limit(30).lean(), MemeBattle.find({ status: 'done', ...clear }).sort({ endsAt: -1 }).limit(20).lean()]);
  return { invites: await present(invites, v), open: await present(open, v), done: await present(done, v) };
}
export async function closeBattles() {
  for (const b of await MemeBattle.find({ status: 'open', endsAt: { $lt: new Date() } }).limit(200).lean()) {
    const winner = b.votesA === b.votesB ? 'tie' : b.votesA > b.votesB ? 'a' : 'b';
    if (!(await MemeBattle.updateOne({ _id: b._id, status: 'open' }, { status: 'done', winner })).modifiedCount) continue;
    if (winner !== 'tie') await Profile.updateOne({ _id: winner === 'a' ? b.aId : b.bId }, { $inc: { 'counts.wins': 1 } });
    for (const [side, id] of [['a', b.aId], ['b', b.bId]] as const) await notify({ userId: String(id), type: 'system', text: winner === 'tie' ? `Your battle “${b.theme}” ended in a tie` : side === winner ? `You won the battle “${b.theme}”` : `You lost the battle “${b.theme}”. Rematch?`, once: `${b._id}:end` });
  }
}
export async function champions() { const r = await Profile.find({ 'counts.wins': { $gt: 0 }, active: true }).sort({ 'counts.wins': -1 }).limit(20).lean(), k = await cards(r.map((x) => x._id)); return { items: r.map((x) => ({ ...k.get(String(x._id))!, wins: x.counts!.wins })) }; }
/** Everyone who posts a public meme with today's tag takes part. */
export async function daily(v: Viewer) {
  const d = dailyTheme(), rows = await Post.find({ kind: 'meme', hashtags: d.tag, status: 'active', hidden: false, audience: 'public', authorId: { $nin: [...v.blocked, ...v.muted].map(oid) }, createdAt: { $gte: new Date(`${d.date}T00:00:00Z`) } }).sort({ 'counts.likes': -1, _id: 1 }).limit(10).lean();
  return { ...d, items: await presentPosts(rows, v) };
}
