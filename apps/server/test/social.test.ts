import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Engagement, Media, Post, Profile, User } from '../src/models/index.js';
import { refreshTrends } from '../src/services/trends.js';
import { dailyCleanup } from '../src/jobs/worker.js';
import { boot, call, png, shutdown, signup, text, until, uploadFile, type TestUser } from './helpers.js';
let a: TestUser, b: TestUser, c: TestUser;
beforeAll(async () => { await boot(true); a = await signup('anna'); b = await signup('ben'); c = await signup('cleo'); }); afterAll(shutdown);
const mk = async (u: TestUser, t: string, more = {}) => (await u.as('post', '/posts', text(t, more))).body;
describe('posts', () => {
  it('counts a like once under parallel taps and undoes it', async () => {
    const p = await mk(a, 'like me'); await Promise.all(Array.from({ length: 6 }, () => b.as('post', `/posts/${p.id}/like`)));
    let r = (await b.as('get', `/posts/${p.id}`)).body; expect(r.counts.likes).toBe(1); expect(r.viewer.liked).toBe(true);
    await Promise.all([b.as('delete', `/posts/${p.id}/like`), b.as('delete', `/posts/${p.id}/like`)]); r = (await b.as('get', `/posts/${p.id}`)).body; expect(r.counts.likes).toBe(0);
    await b.as('post', `/posts/${p.id}/like`); const n = (await a.as('get', '/notifications')).body.items.filter((x: { type: string; postId: string }) => x.type === 'like' && x.postId === p.id); expect(n).toHaveLength(1);
  });
  it('lets only the author edit or delete', async () => { const p = await mk(a, 'mine #one'); expect((await b.as('patch', `/posts/${p.id}`, { text: 'hacked' })).status).toBe(403); expect((await b.as('delete', `/posts/${p.id}`)).status).toBe(403); const e = await a.as('patch', `/posts/${p.id}`, { text: 'mine #two' }); expect(e.body.hashtags).toEqual(['two']); expect(e.body.editedAt).toBeTruthy(); expect((await a.as('delete', `/posts/${p.id}`)).status).toBe(204); expect((await a.as('get', `/posts/${p.id}`)).status).toBe(404); });
  it('threads replies, notifies the right people, and keeps a deleted comment that has replies', async () => {
    const p = await mk(a, 'talk'); const c1 = (await b.as('post', `/posts/${p.id}/comments`, { text: 'first' })).body; const r1 = (await c.as('post', `/posts/${p.id}/comments`, { text: 'reply', parentId: c1.id })).body; const r2 = (await a.as('post', `/posts/${p.id}/comments`, { text: 'deeper', parentId: r1.id })).body;
    expect(r2.parentId).toBe(c1.id); expect((await b.as('get', '/notifications')).body.items.some((n: { type: string }) => n.type === 'reply')).toBe(true);
    await b.as('delete', `/comments/${c1.id}`); const list = (await a.as('get', `/posts/${p.id}/comments`)).body.items; expect(list[0]).toMatchObject({ deleted: true, text: '', replyCount: 2 });
    expect((await a.as('get', `/posts/${p.id}/comments/${c1.id}/replies`)).body.items.map((x: { text: string }) => x.text)).toEqual(['reply', 'deeper']); expect((await a.as('get', `/posts/${p.id}`)).body.counts.comments).toBe(2);
  });
  it('accepts one poll vote per person', async () => { const p = (await a.as('post', '/posts', { kind: 'poll', text: 'tea?', poll: { options: ['Yes', 'No'] } })).body; const o = p.poll.options[0].id; const r = await Promise.all([b.as('post', `/posts/${p.id}/vote`, { optionId: o }), b.as('post', `/posts/${p.id}/vote`, { optionId: o })]); expect(r.map((x) => x.status).sort()).toEqual([200, 409]); expect((await b.as('get', `/posts/${p.id}`)).body.poll).toMatchObject({ totalVotes: 1, myVote: o }); });
  it('shows reposts to followers and removes them with the original', async () => { const p = await mk(a, 'spread this'); await b.as('post', `/posts/${p.id}/repost`); await c.as('post', `/users/${b.id}/follow`); let f = (await c.as('get', '/feed?tab=following')).body.items; expect(f.find((x: { id: string }) => x.id === p.id).repostedBy.username).toBe('ben'); await a.as('delete', `/posts/${p.id}`); f = (await c.as('get', '/feed?tab=following')).body.items; expect(f.some((x: { id: string }) => x.id === p.id)).toBe(false); });
  it('stops an accidental double post', async () => { const t = 'exactly the same long text twice'; await mk(a, t); expect((await a.as('post', '/posts', text(t))).status).toBe(409); });
});
describe('privacy', () => {
  it('keeps a private account private everywhere', async () => {
    const p = await signup('priv'), s = await signup('stranger'); await p.as('patch', '/users/me', { isPrivate: true }); const post = await mk(p, 'secret pancakes #hush');
    expect((await s.as('get', `/posts/${post.id}`)).status).toBe(404); expect((await s.as('post', `/posts/${post.id}/like`)).status).toBe(404); expect((await s.as('get', `/posts/${post.id}/comments`)).status).toBe(404); expect((await s.as('get', '/users/by-name/priv/posts')).status).toBe(403); expect((await s.as('get', '/users/by-name/priv/followers')).status).toBe(403);
    for (const path of ['/search?type=posts&q=pancakes', '/posts/tag/hush', '/feed', '/feed?tab=trending', '/feed?tab=discussions']) expect((await s.as('get', path)).body.items.some((x: { id: string }) => x.id === post.id)).toBe(false);
    expect((await s.as('post', `/users/${p.id}/follow`)).body.followState).toBe('requested'); expect((await s.as('get', `/posts/${post.id}`)).status).toBe(404);
    expect((await p.as('post', `/users/me/follow-requests/${s.id}`)).status).toBe(204); expect((await s.as('get', `/posts/${post.id}`)).status).toBe(200); expect((await s.as('post', `/posts/${post.id}/repost`)).status).toBe(403);
    await p.as('patch', '/users/me', { isPrivate: false }); expect((await c.as('get', `/posts/${post.id}`)).status).toBe(200);
  });
  it('blocks both ways and removes follows', async () => {
    const x = await signup('xena'), y = await signup('yuri'); await y.as('post', `/users/${x.id}/follow`); const p = await mk(x, 'hello yuri'); await x.as('post', `/users/${y.id}/block`);
    expect((await y.as('get', '/users/by-name/xena')).status).toBe(404); expect((await y.as('get', `/posts/${p.id}`)).status).toBe(404); expect((await y.as('post', `/users/${x.id}/follow`)).status).toBe(404); expect((await x.as('get', '/users/me')).body.counts.followers).toBe(0); expect((await y.as('get', '/search?type=people&q=xena')).body.items).toHaveLength(0);
    expect((await x.as('get', '/users/by-name/yuri')).body.isBlocked).toBe(true); await x.as('delete', `/users/${y.id}/block`); expect((await y.as('get', '/users/by-name/xena')).status).toBe(200);
  });
  it('hides posts marked not interested and muted accounts', async () => { const m = await signup('mona'); const p = await mk(a, 'boring thing'), q = await mk(b, 'loud thing'); await m.as('post', `/posts/${p.id}/hide`); await m.as('post', `/users/${b.id}/mute`); const ids = (await m.as('get', '/feed?limit=50')).body.items.map((x: { id: string }) => x.id); expect(ids).not.toContain(p.id); expect(ids).not.toContain(q.id); });
});
describe('feeds', () => {
  it('pages through a ranked feed without repeats or gaps while scores change', async () => {
    const w = await signup('writer'), r = await signup('reader'); for (let i = 0; i < 25; i++) await Post.create({ authorId: w.id, kind: 'text', text: `n${i}`, topics: ['education'] });
    const seen: string[] = []; let cur: string | null = null; do { const pg: { items: { id: string }[]; nextCursor: string | null } = (await r.as('get', `/feed?mode=learn&limit=10${cur ? `&cursor=${cur}` : ''}`)).body; seen.push(...pg.items.map((i) => i.id)); cur = pg.nextCursor; await Post.updateMany({ authorId: w.id }, { $inc: { 'counts.likes': Math.ceil(Math.random() * 50) } }); } while (cur);
    expect(seen).toHaveLength(25); expect(new Set(seen).size).toBe(25); expect((await r.as('get', '/feed?cursor=nope')).status).toBe(400);
  });
  it('puts chosen interests first', async () => { const w = await signup('mixed'), r = await signup('gamer'); await Post.create([{ authorId: w.id, kind: 'text', text: 'a', topics: ['fashion'] }, { authorId: w.id, kind: 'text', text: 'b', topics: ['gaming'] }]); await r.as('patch', '/users/me', { interests: ['gaming'] }); const items = (await r.as('get', '/feed?limit=50')).body.items as { topics: string[] }[]; expect(items.findIndex((x) => x.topics[0] === 'gaming')).toBeLessThan(items.findIndex((x) => x.topics[0] === 'fashion')); });
  it('builds trends from different people and can block a tag', async () => {
    const p = await mk(a, 'look #bigtag'); await b.as('post', `/posts/${p.id}/like`); await c.as('post', `/posts/${p.id}/like`); await mk(a, 'only me #lonely'); await refreshTrends();
    const t = (await b.as('get', '/search/trends')).body.items as { tag: string; people: number; isDemo: boolean }[]; expect(t.find((x) => x.tag === 'bigtag')).toMatchObject({ people: 3, isDemo: false }); expect(t.some((x) => x.tag === 'lonely')).toBe(false);
    const mod = await signup('modder', { role: 'moderator' }); await mod.as('put', '/admin/trends/bigtag', { blocked: true }); expect((await b.as('get', '/search/trends')).body.items.some((x: { tag: string }) => x.tag === 'bigtag')).toBe(false);
  });
});
describe('media', () => {
  it('re-encodes images, drops metadata, and ignores a false file name', async () => {
    const m = await uploadFile(a, await png()); expect(m.status).toBe(201); expect(m.body).toMatchObject({ type: 'image', status: 'ready', width: 640 }); const file = readFileSync(resolve('storage-test', m.body.url.replace('/media/', ''))); expect(file.includes('secret-location-note')).toBe(false);
    expect((await uploadFile(a, Buffer.from('<script>alert(1)</script>'), 'cute.jpg')).status).toBe(415); expect((await uploadFile(a, Buffer.concat([(await png()).subarray(0, 300)]), 'cut.jpg')).status).toBe(400);
    expect((await b.as('post', '/posts', { kind: 'image', mediaIds: [m.body.id] })).body.error.code).toBe('media_missing'); expect((await a.as('post', '/posts', { kind: 'meme', mediaIds: [m.body.id], memeCategory: 'coding' })).status).toBe(201); expect((await b.as('get', '/feed/memes?category=coding')).body.items).toHaveLength(1);
  });
  it('processes a Short with FFmpeg, then shows it to others', async () => {
    const m = await uploadFile(a, resolve('seed-assets/shorts/coffee.mp4'), 'v.mp4'); expect(m.body.status).toBe('processing'); const p = (await a.as('post', '/posts', { kind: 'short', mediaIds: [m.body.id], text: 'fresh' })).body;
    await until(async () => (await a.as('get', `/media/${m.body.id}`)).body.status === 'ready'); const seen = await until(async () => (await b.as('get', '/feed/shorts')).body.items.find((x: { id: string }) => x.id === p.id)); expect(seen.media[0]).toMatchObject({ status: 'ready', width: 540, height: 960 });
  });
  it('removes unused files after a day, and everything after an account is purged', async () => {
    const z = await signup('zed'); const m = (await uploadFile(z, await png('#ff0000'))).body; const path = resolve('storage-test', m.url.replace('/media/', '')); const p = await mk(z, 'bye'); await b.as('post', `/posts/${p.id}/like`); await z.as('post', `/users/${b.id}/follow`); const before = (await Profile.findById(b.id).lean())!.counts!.followers;
    await z.as('post', '/users/me/delete', { password: 'correct-horse-1' }); await User.updateOne({ _id: z.id }, { deleteAfter: new Date(0) }); await dailyCleanup();
    expect(existsSync(path)).toBe(false); expect(await User.exists({ _id: z.id })).toBeNull(); expect(await Post.exists({ authorId: z.id })).toBeNull(); expect(await Media.exists({ ownerId: z.id })).toBeNull(); expect(await Engagement.exists({ userId: z.id })).toBeNull(); expect((await Profile.findById(b.id).lean())!.counts!.followers).toBe(before - 1);
  });
});
describe('AI', () => {
  it('labels sample results, asks for consent, and enforces the daily limit', async () => {
    const u = await signup('aiuser'); const r = await u.as('post', '/ai/meme-captions', { topic: 'monday meetings' }); expect(r.body).toMatchObject({ isMock: true, provider: 'mock', remainingToday: 4 }); expect(r.body.result.length).toBeGreaterThan(1);
    expect((await u.as('post', '/ai/rewrite', { text: 'helo', action: 'grammar' })).status).toBe(400); expect((await u.as('post', '/ai/rewrite', { text: 'helo', action: 'grammar', consent: true })).status).toBe(200);
    const chat = (await u.as('post', '/ai/chat', { text: 'hi' })).body; expect((await b.as('get', `/ai/chats/${chat.conversationId}`)).status).toBe(404); await u.as('post', '/ai/chat', { text: 'more', conversationId: chat.conversationId }); expect((await u.as('get', `/ai/chats/${chat.conversationId}`)).body.items).toHaveLength(4);
    await u.as('post', '/ai/chat', { text: 'five' }); expect((await u.as('post', '/ai/chat', { text: 'six' })).body.error.code).toBe('ai_daily_limit');
  });
});
describe('moderation', () => {
  it('goes from report to removal to suspension, with an audit trail', async () => {
    const bad = await signup('baddie'), mod = await signup('mod2', { role: 'moderator' }), admin = await signup('boss', { role: 'admin' }); const p = await mk(bad, 'awful words'); const rep = { targetType: 'post', targetId: p.id, reason: 'harassment' };
    expect((await b.as('post', '/reports', rep)).status).toBe(201); expect((await b.as('post', '/reports', rep)).status).toBe(409); await c.as('post', '/reports', rep); expect((await bad.as('post', '/reports', rep)).status).toBe(403);
    const q = (await mod.as('get', '/admin/reports')).body.items.find((x: { targetId: string }) => x.targetId === p.id); expect(q).toMatchObject({ reports: 2, snapshot: 'awful words' }); expect(JSON.stringify((await mod.as('get', '/admin/users?q=baddie')).body)).not.toContain('@example.com');
    expect((await mod.as('post', '/admin/reports/resolve', { ...rep, reason: undefined, action: 'remove_content' })).status).toBe(204); expect((await b.as('get', `/posts/${p.id}`)).status).toBe(404); expect((await mod.as('post', `/admin/users/${admin.id}/suspend`, { reason: 'coup' })).status).toBe(403);
    await mod.as('post', `/admin/users/${bad.id}/suspend`, { reason: 'repeat harassment' }); expect((await bad.as('get', '/users/me')).status).toBe(401); expect((await call('post', '/auth/login', { identifier: 'baddie', password: 'correct-horse-1' })).body.error.code).toBe('account_suspended');
    await mod.as('post', `/admin/users/${bad.id}/restore`); expect((await call('post', '/auth/login', { identifier: 'baddie', password: 'correct-horse-1' })).status).toBe(200); expect((await admin.as('get', '/admin/audit')).body.items.map((x: { action: string }) => x.action)).toEqual(expect.arrayContaining(['user.suspend', 'user.restore', 'report.remove_content']));
    await admin.as('put', '/admin/flags/ai', { enabled: false }); expect((await b.as('post', '/ai/chat', { text: 'x' })).body.error.code).toBe('ai_off'); await admin.as('put', '/admin/flags/ai', { enabled: true }); for (const x of ['stats', 'health', 'ai-usage', 'posts', 'trends']) expect((await admin.as('get', `/admin/${x}`)).status).toBe(200);
  });
});
describe('API docs', () => { it('describes every route', async () => { const { openapi } = await import('../src/utils/openapi.js'); const d = openapi(); expect(Object.keys(d.paths).length).toBeGreaterThan(60); expect(d.paths['/api/posts/{id}/like']).toHaveProperty('post'); }); });
