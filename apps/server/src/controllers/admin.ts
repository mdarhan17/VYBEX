import { statfs } from 'node:fs/promises';
import mongoose from 'mongoose';
import { MEME_CATEGORIES, POST_KINDS, ROLES } from '@vybex/shared';
import { objectId, pageQuery, z } from '@vybex/validation';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';
import { queues } from '../jobs/queues.js';
import * as M from '../models/index.js';
import { FLAGS } from '../services/flags.js';
import * as mod from '../services/moderation.js';
import { removePost } from '../services/posts.js';
import { cards, mediaDto } from '../services/present.js';
import { storageRoot } from '../services/storage.js';
import { getTrends, refreshTrends } from '../services/trends.js';
import { forbidden, notFound } from '../utils/errors.js';
import { before, escapeRegex, paginate } from '../utils/cursor.js';
import { createRoutes } from '../utils/route.js';
const { router, add } = createRoutes('/admin');
export default router;
const mo = { auth: 'moderator' as const }, ad = { auth: 'admin' as const };
const ago = (d: number) => new Date(Date.now() - d * 864e5);
type AnyModel = { aggregate<T>(p: mongoose.PipelineStage[]): Promise<T[]> };
async function perDay(model: unknown, match: Record<string, unknown>) {
  const rows = await (model as AnyModel).aggregate<{ _id: string; n: number }>([{ $match: { ...match, createdAt: { $gt: ago(14) } } }, { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d' } }, n: { $sum: 1 } } }]);
  const by = new Map(rows.map((r) => [r._id, r.n]));
  return Array.from({ length: 14 }, (_, i) => { const day = ago(13 - i).toISOString().slice(0, 10); return { day, count: by.get(day) ?? 0 }; });
}
add('get', '/stats', 'Totals and daily activity', mo, async () => {
  const notRepost = { repostOf: null, status: 'active' as const };
  const [users, demoUsers, posts, demoPosts, comments, reports, active, newUsers, newPosts] = await Promise.all([
    M.User.countDocuments({ isDemo: false }), M.User.countDocuments({ isDemo: true }), M.Post.countDocuments({ ...notRepost, isDemo: false }), M.Post.countDocuments({ ...notRepost, isDemo: true }), M.Comment.countDocuments({ deletedAt: null }), M.Report.countDocuments({ status: 'open' }),
    M.Session.distinct('userId', { lastUsedAt: { $gt: ago(1) } }).then((x) => x.length), perDay(M.User, { isDemo: false }), perDay(M.Post, { ...notRepost, isDemo: false }),
  ]);
  return { users, demoUsers, posts, demoPosts, comments, openReports: reports, activeToday: active, series: newUsers.map((d, i) => ({ day: d.day, users: d.count, posts: newPosts[i]!.count })) };
});
add('get', '/users', 'Find users', { ...mo, query: pageQuery.extend({ q: z.string().trim().max(80).default(''), status: z.enum(['active', 'suspended', 'deleting']).optional(), role: z.enum(ROLES).optional() }) }, async ({ query, user }) => {
  const f: Record<string, unknown> = { ...before(query.cursor), ...(query.status ? { status: query.status } : {}), ...(query.role ? { role: query.role } : {}) };
  if (query.q) { const rx = { $regex: `^${escapeRegex(query.q.toLowerCase())}` }; const ids = await M.Profile.find({ username: rx }, '_id').limit(200).lean(); f.$or = [{ _id: { $in: ids.map((i) => i._id) } }, ...(user.role === 'admin' ? [{ email: rx }] : [])]; }
  const p = paginate(await M.User.find(f).sort({ _id: -1 }).limit(query.limit + 1).lean(), query.limit);
  const prof = new Map((await M.Profile.find({ _id: { $in: p.rows.map((r) => r._id) } }).lean()).map((x) => [String(x._id), x]));
  // Only admins see email addresses.
  return { items: p.rows.map((u) => { const x = prof.get(String(u._id)); return { id: String(u._id), username: x?.username ?? '', displayName: x?.displayName ?? '', email: user.role === 'admin' ? u.email : null, role: u.role, status: u.status, suspendedReason: u.suspendedReason, isVerified: x?.isVerified ?? false, isDemo: u.isDemo, followers: x?.counts?.followers ?? 0, posts: x?.counts?.posts ?? 0, createdAt: u.createdAt }; }), nextCursor: p.nextCursor };
});
add('post', '/users/:id/suspend', 'Suspend an account', { ...mo, body: z.object({ reason: z.string().trim().min(3, 'Give a reason').max(300) }) }, async ({ user, params, body }) => mod.setSuspended(user, params.id!, true, body.reason));
add('post', '/users/:id/restore', 'Lift a suspension', mo, async ({ user, params }) => mod.setSuspended(user, params.id!, false, ''));
add('patch', '/users/:id', 'Change role or verification', { ...ad, body: z.object({ role: z.enum(ROLES), isVerified: z.boolean() }).partial() }, async ({ user, params, body }) => {
  if (!(await M.User.exists({ _id: params.id }))) throw notFound('No such user');
  if (body.role) { if (params.id === user.id) throw forbidden('You cannot change your own role'); await M.User.updateOne({ _id: params.id }, { role: body.role }); }
  if (body.isVerified !== undefined) await M.Profile.updateOne({ _id: params.id }, { isVerified: body.isVerified });
  await mod.audit(user.id, 'user.update', params.id!, body);
});
add('get', '/reports', 'Reported items', { ...mo, query: z.object({ status: z.enum(['open', 'actioned', 'dismissed']).default('open') }) }, async ({ query }) => mod.queue(query.status));
add('post', '/reports/resolve', 'Handle a reported item', { ...mo, body: z.object({ targetType: z.enum(['user', 'post', 'comment', 'message']), targetId: objectId, action: z.enum(['dismiss', 'remove_content', 'suspend_user']), note: z.string().trim().max(300).default('') }) }, async ({ user, body }) => mod.resolve(user, body));
add('get', '/posts', 'Public posts, and posts with an open report', { ...mo, query: pageQuery.extend({ kind: z.enum(POST_KINDS).optional(), category: z.enum(MEME_CATEGORIES).optional() }) }, async ({ query }) => {
  const reported = await M.Report.distinct('targetId', { status: 'open', targetType: 'post' });
  const p = paginate(await M.Post.find({ $and: [before(query.cursor), { repostOf: null, status: 'active', ...(query.kind ? { kind: query.kind } : {}), ...(query.category ? { memeCategory: query.category } : {}) }, { $or: [{ audience: 'public' }, { _id: { $in: reported } }] }] }).sort({ _id: -1 }).limit(query.limit + 1).lean(), query.limit);
  const [people, media] = await Promise.all([cards(p.rows.map((r) => r.authorId)), M.Media.find({ _id: { $in: p.rows.flatMap((r) => r.mediaIds.slice(0, 1)) } }).lean()]);
  const mm = new Map(media.map((m) => [String(m._id), mediaDto(m)]));
  return { items: p.rows.map((r) => ({ id: String(r._id), kind: r.kind, text: r.text, author: people.get(String(r.authorId)), media: mm.get(String(r.mediaIds[0])) ?? null, counts: r.counts, isDemo: r.isDemo, createdAt: r.createdAt })), nextCursor: p.nextCursor };
});
add('delete', '/posts/:id', 'Remove a post', { ...mo, body: z.object({ note: z.string().trim().min(3, 'Give a reason').max(300) }) }, async ({ user, params, body }) => {
  const p = await M.Post.findById(params.id).lean(); if (!p || p.status === 'removed') throw notFound('That post is gone');
  await removePost(params.id!); await M.Report.updateMany({ targetId: params.id, status: 'open' }, { status: 'actioned' });
  await M.ModerationAction.create({ moderatorId: user.id, action: 'remove_content', targetType: 'post', targetId: params.id, targetUserId: p.authorId, note: body.note }); await mod.audit(user.id, 'post.remove', params.id!, { note: body.note });
});
add('get', '/trends', 'Current trends and blocked tags', mo, async () => ({ ...(await getTrends('world')), blocked: (await M.Hashtag.find({ blocked: true }).sort({ tag: 1 }).lean()).map((h) => h.tag) }));
add('put', '/trends/:tag', 'Block or allow a hashtag in trends', { ...mo, params: z.object({ tag: z.string().trim().toLowerCase().min(1).max(40) }), body: z.object({ blocked: z.boolean() }) }, async ({ user, params, body }) => { await M.Hashtag.updateOne({ tag: params.tag }, { blocked: body.blocked }, { upsert: true }); await refreshTrends(); await mod.audit(user.id, body.blocked ? 'trend.block' : 'trend.allow', params.tag); });
add('get', '/flags', 'Feature flags', ad, async () => ({ items: (await M.FeatureFlag.find().sort({ key: 1 }).lean()).map((f) => ({ key: f.key, enabled: f.enabled, description: f.description })) }));
add('put', '/flags/:key', 'Turn a feature on or off', { ...ad, params: z.object({ key: z.enum(FLAGS.map((f) => f.key) as [string, ...string[]]) }), body: z.object({ enabled: z.boolean() }) }, async ({ user, params, body }) => { await M.FeatureFlag.updateOne({ key: params.key }, { enabled: body.enabled }, { upsert: true }); await mod.audit(user.id, 'flag.set', params.key, body); });
add('get', '/ai-usage', 'AI requests and cost over 14 days', ad, async () => {
  const rows = await M.AIUsage.aggregate<{ _id: { day: string; feature: string }; n: number; failed: number; input: number; output: number; cost: number }>([{ $match: { createdAt: { $gt: ago(14) } } }, { $group: { _id: { day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d' } }, feature: '$feature' }, n: { $sum: 1 }, failed: { $sum: { $cond: ['$ok', 0, 1] } }, input: { $sum: '$inputTokens' }, output: { $sum: '$outputTokens' }, cost: { $sum: '$costUsd' } } }, { $sort: { '_id.day': 1 } }]);
  return { provider: env.AI_PROVIDER, dailyBudgetUsd: env.AI_DAILY_BUDGET_USD, spentTodayUsd: Number((await redis.get(`ai:spend:${new Date().toISOString().slice(0, 10)}`)) ?? 0), rows: rows.map((r) => ({ day: r._id.day, feature: r._id.feature, requests: r.n, failed: r.failed, inputTokens: r.input, outputTokens: r.output, costUsd: r.cost })) };
});
add('get', '/health', 'System health and storage', mo, async () => {
  const t = Date.now(), mongo = await mongoose.connection.db!.admin().ping().then(() => Date.now() - t, () => null);
  const t2 = Date.now(), rd = await redis.ping().then(() => Date.now() - t2, () => null);
  const [files] = await M.Media.aggregate<{ n: number; bytes: number }>([{ $group: { _id: null, n: { $sum: 1 }, bytes: { $sum: '$bytes' } } }]);
  const disk = env.STORAGE_DRIVER === 'local' ? await statfs(storageRoot).then((s) => s.bavail * s.bsize, () => null) : null;
  const [video, push] = await Promise.all([queues().video.getJobCounts('waiting', 'active', 'failed'), queues().push.getJobCounts('waiting', 'active', 'failed')]);
  return { mongoMs: mongo, redisMs: rd, uptimeSec: Math.round(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / 1048576), storage: { driver: env.STORAGE_DRIVER, files: files?.n ?? 0, bytes: files?.bytes ?? 0, freeBytes: disk }, queues: { video, push } };
});
add('get', '/audit', 'Audit log', { ...ad, query: pageQuery }, async ({ query }) => { const p = paginate(await M.AuditLog.find(before(query.cursor)).sort({ _id: -1 }).limit(query.limit + 1).lean(), query.limit); const c = await cards(p.rows.map((r) => r.actorId)); return { items: p.rows.map((r) => ({ id: String(r._id), actor: c.get(String(r.actorId)), action: r.action, target: r.target, meta: r.meta, createdAt: r.createdAt })), nextCursor: p.nextCursor }; });
