import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Secret, TOTP } from 'otpauth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Media, MemeBattle, Notification, Post, Story, Streak, User } from '../src/models/index.js';
import { quickCleanup } from '../src/jobs/worker.js';
import { boot, call, png, shutdown, signup, text, until, uploadFile, url, type TestUser } from './helpers.js';
let a: TestUser, b: TestUser, c: TestUser, x: TestUser, k = 0; const cid = () => `phase2-id-${++k}`;
beforeAll(async () => { await boot(true); a = await signup('asha'); b = await signup('bela'); c = await signup('chad'); x = await signup('xeno'); await a.as('post', `/users/${b.id}/follow`); await b.as('post', `/users/${a.id}/follow`); await c.as('post', `/users/${a.id}/follow`); }); afterAll(shutdown);
const meme = async (u: TestUser, more = {}) => { const m = (await uploadFile(u, await png())).body; return (await u.as('post', '/posts', { kind: 'meme', mediaIds: [m.id], ...more })).body; };
describe('two-factor login', () => {
  it('needs a code at login, uses each code once, and accepts backup codes', async () => {
    const u = await signup('secure'), s = (await u.as('post', '/auth/2fa/setup')).body, t = new TOTP({ secret: Secret.fromBase32(s.secret) }), now = Date.now(); expect(s.qr.length).toBeGreaterThan(20);
    const login = (otp?: string) => call('post', '/auth/login', { identifier: 'secure', password: 'correct-horse-1', ...(otp ? { otp } : {}) }); expect((await login()).status).toBe(200);
    expect((await u.as('post', '/auth/2fa/enable', { code: '000000' })).status).toBe(400); const first = t.generate({ timestamp: now }), codes = (await u.as('post', '/auth/2fa/enable', { code: first })).body.backupCodes; expect(codes).toHaveLength(8);
    expect((await login()).body.error.code).toBe('two_factor_required'); expect((await login(first)).body.error.code).toBe('two_factor_invalid'); const next = t.generate({ timestamp: now + 30_000 }); expect((await login(next)).status).toBe(200); expect((await login(next)).status).toBe(401);
    expect((await login(codes[0].toUpperCase())).status).toBe(200); expect((await login(codes[0])).status).toBe(401); expect((await call('post', '/auth/login', { identifier: 'secure', password: 'bad', otp: codes[1] })).body.error.code).toBe('invalid_credentials');
    const row = JSON.stringify(await User.findById(u.id).lean()); expect(row).not.toContain(s.secret); expect(row).not.toContain(codes[1]); expect((await u.as('get', '/users/me')).body.twoFactor).toBe(true); expect((await u.as('post', '/auth/2fa/disable', { code: codes[2] })).status).toBe(204); expect((await login()).status).toBe(200);
  });
});
describe('voice notes', () => {
  it('converts a recording and plays it with range requests', async () => {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2', '-c:a', 'libopus', '/tmp/v.webm']); const up = await uploadFile(a, '/tmp/v.webm', 'v.webm', 'voice'); expect(up.body).toMatchObject({ type: 'audio', thumbUrl: null }); expect(up.body.durationMs).toBeGreaterThan(1800);
    const conv = (await a.as('post', '/conversations', { memberIds: [b.id] })).body, m = (await a.as('post', `/conversations/${conv.id}/messages`, { clientId: cid(), mediaId: up.body.id })).body; expect(m.audio.id).toBe(up.body.id); expect(m.photo).toBeNull();
    const r = await fetch(url + m.audio.url, { headers: { range: 'bytes=0-99' } }); expect(r.status).toBe(206); expect(r.headers.get('content-type')).toContain('audio/mp4'); expect((await r.arrayBuffer()).byteLength).toBe(100); expect((await uploadFile(a, await png(), 'x.jpg', 'voice')).status).toBe(400);
  });
});
describe('stories', () => {
  const add = async (u: TestUser, more = {}) => u.as('post', '/stories', { mediaId: (await uploadFile(u, await png(), 'a.jpg', 'story')).body.id, ...more }), of = async (u: TestUser, who: TestUser) => ((await u.as('get', '/stories')).body.items as { user: { id: string }; stories: { id: string; seen: boolean; media: { url: string } }[] }[]).find((g) => g.user.id === who.id)?.stories ?? [];
  it('shows followers only, separates close friends, and counts views once', async () => {
    const s = (await add(a, { caption: 'hi' })).body, close = (await add(a, { audience: 'close' })).body; expect(await of(b, a)).toHaveLength(1); expect(await of(x, a)).toHaveLength(0); expect((await x.as('post', `/stories/${s.id}/view`)).status).toBe(404); expect((await b.as('post', `/stories/${close.id}/view`)).status).toBe(404);
    expect((await a.as('post', `/users/me/close-friends/${x.id}`)).status).toBe(400); await a.as('post', `/users/me/close-friends/${b.id}`); expect(await of(b, a)).toHaveLength(2); expect(await of(c, a)).toHaveLength(1);
    await b.as('post', `/stories/${s.id}/view`); await b.as('put', `/stories/${s.id}/reaction`, { reaction: 'fire' }); const v = (await a.as('get', `/stories/${s.id}/viewers`)).body.items; expect(v).toHaveLength(1); expect(v[0].reaction).toBe('fire'); expect((await b.as('get', `/stories/${s.id}/viewers`)).status).toBe(404); expect((await of(b, a))[0]!.seen).toBe(true);
    const r = await b.as('post', `/stories/${s.id}/reply`, { text: 'nice', clientId: cid() }); expect(r.body).toMatchObject({ text: 'nice', fromStory: true });
  });
  it('stops the file and the story at the same moment', async () => { const s = (await add(b)).body, link = (await of(a, b))[0]!.media.url; expect((await fetch(url + link)).status).toBe(200); await Story.updateOne({ _id: s.id }, { expiresAt: new Date(0) }); await Media.updateOne({ _id: s.media.id }, { expiresAt: new Date(Date.now() - 1) }); expect(await of(a, b)).toHaveLength(0); expect((await fetch(url + link)).status).toBe(404); await quickCleanup(); expect(await Media.exists({ _id: s.media.id })).toBeNull(); });
});
describe('snaps', () => {
  it('opens once, for the receiver only, and never puts the link in the chat', async () => {
    const conv = (await a.as('post', '/conversations', { memberIds: [b.id] })).body, snap = async (u: TestUser) => (await u.as('post', `/conversations/${conv.id}/messages`, { clientId: cid(), snap: true, mediaId: (await uploadFile(u, await png(), 'a.jpg', 'snap')).body.id })).body, m = await snap(a); expect(m).toMatchObject({ photo: null, snap: { type: 'image', opened: false } }); expect(JSON.stringify((await b.as('get', `/conversations/${conv.id}/messages?limit=1`)).body)).not.toContain('chat-media');
    expect((await a.as('post', `/conversations/messages/${m.id}/open`)).status).toBe(403); expect((await x.as('post', `/conversations/messages/${m.id}/open`)).status).toBe(404); const r = await Promise.all([1, 2, 3].map(() => b.as('post', `/conversations/messages/${m.id}/open`))); expect(r.map((q) => q.status).sort()).toEqual([200, 403, 403]); expect((await fetch(url + r.find((q) => q.status === 200)!.body.url)).status).toBe(200);
    expect((await a.as('get', `/conversations/${conv.id}/messages?limit=1`)).body.items[0].snap.opened).toBe(true); await snap(b); expect((await a.as('get', `/conversations/${conv.id}`)).body.streak).toBe(1);
    const d = Math.floor(Date.now() / 864e5); await Streak.updateOne({}, { count: 4, countDay: d - 1, days: { [a.id]: d - 1, [b.id]: d - 1 } }); await snap(a); expect((await a.as('get', `/conversations/${conv.id}`)).body.streak).toBe(4); await snap(b); expect((await a.as('get', `/conversations/${conv.id}`)).body.streak).toBe(5); await Streak.updateOne({}, { countDay: d - 3 }); expect((await a.as('get', `/conversations/${conv.id}`)).body.streak).toBe(0);
  });
});
describe('communities', () => {
  it('keeps private posts inside, handles requests, bans and moderators', async () => {
    const g = (await a.as('post', '/communities', { name: 'Tea Lab', slug: 'tea-lab', isPrivate: true, rules: ['Be kind'] })).body; expect(g.role).toBe('owner'); expect((await b.as('post', '/communities', { name: 'Copy', slug: 'tea-lab' })).status).toBe(409); const p = (await a.as('post', '/posts', text('secret brew #teatime', { communityId: g.id }))).body; expect(p.community.slug).toBe('tea-lab');
    expect((await b.as('post', '/posts', text('let me in', { communityId: g.id }))).body.error.code).toBe('not_a_member'); for (const q of [`/posts/${p.id}`]) expect((await b.as('get', q)).status).toBe(404); expect((await b.as('get', '/communities/tea-lab/posts')).status).toBe(403); expect((await b.as('get', '/communities/tea-lab/members')).status).toBe(403); for (const q of ['/feed?tab=following', '/feed', '/search?type=posts&q=brew', '/posts/tag/teatime', '/users/by-name/asha/posts']) expect((await b.as('get', q)).body.items.some((i: { id: string }) => i.id === p.id)).toBe(false);
    expect((await b.as('post', '/communities/tea-lab/join')).body.requested).toBe(true); expect((await b.as('post', `/communities/tea-lab/members/${b.id}`, { action: 'approve' })).status).toBe(403); await a.as('post', `/communities/tea-lab/members/${b.id}`, { action: 'approve' }); expect((await b.as('get', `/posts/${p.id}`)).status).toBe(200); expect((await b.as('get', '/feed')).body.items.some((i: { id: string }) => i.id === p.id)).toBe(true); expect((await b.as('post', `/posts/${p.id}/repost`)).status).toBe(403);
    // Changing account privacy must not leak community posts.
    await a.as('patch', '/users/me', { isPrivate: true }); await a.as('patch', '/users/me', { isPrivate: false }); expect((await c.as('get', `/posts/${p.id}`)).status).toBe(404);
    const bp = (await b.as('post', '/posts', text('spam spam', { communityId: g.id }))).body; await a.as('post', `/communities/tea-lab/members/${b.id}`, { action: 'make_moderator' }); expect((await b.as('post', `/communities/tea-lab/members/${a.id}`, { action: 'ban' })).status).toBe(403); expect((await a.as('delete', `/communities/tea-lab/posts/${bp.id}`)).status).toBe(204); await a.as('post', `/communities/tea-lab/members/${b.id}`, { action: 'ban' }); expect((await b.as('get', `/posts/${p.id}`)).status).toBe(404); expect((await b.as('post', '/communities/tea-lab/join')).status).toBe(403); expect((await a.as('get', '/communities/tea-lab')).body).toMatchObject({ members: 1, posts: 1 });
  });
  it('passes ownership on when the owner leaves', async () => { await a.as('post', '/communities', { name: 'Open Mic', slug: 'open-mic' }); await b.as('post', '/communities/open-mic/join'); await c.as('post', '/communities/open-mic/join'); await a.as('delete', '/communities/open-mic/join'); expect((await b.as('get', '/communities/open-mic')).body).toMatchObject({ role: 'owner', members: 2 }); await b.as('delete', '/communities/open-mic/join'); await c.as('delete', '/communities/open-mic/join'); expect((await c.as('get', '/communities/open-mic')).status).toBe(404); });
});
describe('memes', () => {
  it('builds a remix chain with credit, and respects a no-remix choice', async () => {
    const root = await meme(a), r1 = await meme(b, { remixOf: root.id }), r2 = await meme(c, { remixOf: r1.id }); expect(r2.remixOf).toEqual({ id: r1.id, username: 'bela' }); const t = (await x.as('get', `/posts/${r1.id}/chain`)).body.items; expect(t.map((n: { parentId: string | null }) => n.parentId)).toEqual([null, root.id, r1.id]); expect((await a.as('get', `/posts/${root.id}`)).body.remixes).toBe(1);
    const no = await meme(a, { allowRemix: false }); const m = (await uploadFile(b, await png())).body; expect((await b.as('post', '/posts', { kind: 'meme', mediaIds: [m.id], remixOf: no.id })).body.error.code).toBe('remix_not_allowed');
  });
  it('runs a battle: hidden tallies, one vote each, no self-votes, one winner', async () => {
    const pa = await meme(a), pb = await meme(b), bt = (await a.as('post', '/battles', { opponent: 'bela', postId: pa.id, theme: 'Mondays' })).body; expect((await a.as('post', '/battles', { opponent: 'bela', postId: pb.id, theme: 'Mondays' })).status).toBe(400); expect((await c.as('post', `/battles/${bt.id}/answer`, { postId: null })).status).toBe(404); expect((await b.as('post', `/battles/${bt.id}/answer`, { postId: pb.id })).body.status).toBe('open');
    expect((await a.as('post', `/battles/${bt.id}/vote`, { choice: 'a' })).status).toBe(403); expect((await x.as('get', '/battles')).body.open[0]).toMatchObject({ a: { votes: null }, canVote: true }); const v = await Promise.all([1, 2, 3].map(() => c.as('post', `/battles/${bt.id}/vote`, { choice: 'b' }))); expect(v.map((q) => q.status).sort()).toEqual([200, 409, 409]); expect(v.find((q) => q.status === 200)!.body).toMatchObject({ a: { votes: 0 }, b: { votes: 1 }, canVote: false });
    await MemeBattle.updateOne({ _id: bt.id }, { endsAt: new Date(0) }); expect((await x.as('post', `/battles/${bt.id}/vote`, { choice: 'a' })).status).toBe(400); await Promise.all([quickCleanup(), quickCleanup()]); expect((await x.as('get', '/battles')).body.done[0].winner).toBe('b'); expect((await x.as('get', '/users/by-name/bela')).body.counts.wins).toBe(1); expect((await x.as('get', '/battles/leaderboard')).body.items[0]).toMatchObject({ username: 'bela', wins: 1 }); expect(await Notification.countDocuments({ dedupeKey: `system:${bt.id}:end` })).toBe(2);
    const day = (await x.as('get', '/battles/daily')).body; const e = await meme(c, { text: `mine #${day.tag}` }); expect((await x.as('get', '/battles/daily')).body.items[0].id).toBe(e.id);
  });
});
describe('threads, subscriptions and playlists', () => {
  it('stores a thread and its hashtags', async () => { const p = (await a.as('post', '/posts', text('one', { thread: ['two', 'three #late'] }))).body; expect(p.thread).toEqual(['two', 'three #late']); expect(p.hashtags).toEqual(['late']); expect((await a.as('patch', `/posts/${p.id}`, { text: 'uno' })).body.hashtags).toEqual(['late']); });
  it('subscribes separately from following', async () => { await Promise.all([x.as('post', `/users/${a.id}/subscribe`), x.as('post', `/users/${a.id}/subscribe`)]); const p = (await x.as('get', '/users/by-name/asha')).body; expect(p).toMatchObject({ subscribed: true, followState: 'none' }); expect(p.counts.subscribers).toBe(1); await x.as('delete', `/users/${a.id}/subscribe`); expect((await x.as('get', '/users/by-name/asha')).body.counts.subscribers).toBe(0); });
  it('keeps titled videos in playlists and remembers the position', async () => {
    const m = (await uploadFile(a, resolve('seed-assets/shorts/coffee.mp4'), 'v.mp4')).body, p = (await a.as('post', '/posts', { kind: 'video', mediaIds: [m.id], title: 'How coffee works' })).body; expect(p.title).toBe('How coffee works'); await until(async () => (await Post.findById(p.id).lean())!.status === 'active');
    const l = (await b.as('post', '/playlists', { title: 'Later', isPublic: false })).body; await b.as('put', `/playlists/${l.id}/items/${p.id}`); await b.as('put', `/playlists/${l.id}/items/${p.id}`); expect((await b.as('get', `/playlists/${l.id}`)).body).toMatchObject({ playlist: { items: 1 }, items: [{ id: p.id }] }); expect((await a.as('get', `/playlists/${l.id}`)).status).toBe(404); expect((await a.as('put', `/playlists/${l.id}/items/${p.id}`)).status).toBe(404);
    await b.as('put', `/playlists/history/${p.id}`, { positionMs: 1500 }); expect((await b.as('get', '/playlists/history')).body.items[0].positionMs).toBe(1500); await a.as('delete', `/posts/${p.id}`); expect((await b.as('get', `/playlists/${l.id}`)).body.playlist.items).toBe(0);
  });
});
