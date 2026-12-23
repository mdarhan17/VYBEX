import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Media } from '../src/models/index.js';
import { boot, png, shutdown, signup, text, uploadFile, url, type TestUser } from './helpers.js';
let a: TestUser, b: TestUser, x: TestUser; const open: Socket[] = [];
const join = (u: TestUser) => new Promise<Socket>((ok, no) => { const s = io(url, { auth: { token: u.token }, transports: ['websocket'], forceNew: true, reconnection: false }); open.push(s); s.on('connect', () => setTimeout(() => ok(s), 250)); s.on('connect_error', no); });
const next = <T>(s: Socket, ev: string, ms = 4000) => new Promise<T>((ok, no) => { const t = setTimeout(() => no(new Error(`no ${ev}`)), ms); s.once(ev, (v: T) => { clearTimeout(t); ok(v); }); });
const silent = (s: Socket, ev: string, ms = 500) => new Promise<boolean>((ok) => { const f = () => ok(false); s.once(ev, f); setTimeout(() => { s.off(ev, f); ok(true); }, ms); });
let k = 0; const say = (t: string, more = {}) => ({ clientId: `client-id-${++k}`, text: t, ...more });
beforeAll(async () => { await boot(); a = await signup('ava'); b = await signup('bo'.padEnd(3, 'b')); x = await signup('xtra'); await a.as('post', `/users/${b.id}/follow`); await b.as('post', `/users/${a.id}/follow`); });
afterAll(async () => { open.forEach((s) => s.disconnect()); await shutdown(); });
describe('chat', () => {
  it('refuses sockets without a valid token', async () => { await expect(join({ ...a, token: 'nope' })).rejects.toThrow(); });
  it('delivers in real time with typing, receipts and online status', async () => {
    const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; expect((await b.as('post', '/conversations', { memberIds: [a.id] })).body.id).toBe(c.id);
    const sa = await join(a); const on = next<{ userId: string; online: boolean }>(sa, 'presence'); const sb = await join(b); expect(await on).toEqual({ userId: b.id, online: true });
    const got = next<{ text: string; seq: number }>(sb, 'message:new'); const sent = (await a.as('post', `/conversations/${c.id}/messages`, say('hello'))).body; expect((await got).text).toBe('hello');
    const typing = next<{ typing: boolean }>(sa, 'typing'); sb.emit('typing', { conversationId: c.id, typing: true }); expect((await typing).typing).toBe(true);
    const del = next<{ lastDeliveredSeq: number; lastReadSeq: number }>(sa, 'receipt'); sb.emit('conversation:delivered', { conversationId: c.id, seq: sent.seq }); expect(await del).toMatchObject({ lastDeliveredSeq: 1, lastReadSeq: 0 });
    const rd = next<{ lastReadSeq: number }>(sa, 'receipt'); expect((await b.as('get', '/conversations/unread')).body.count).toBe(1); await b.as('post', `/conversations/${c.id}/read`, { seq: 1 }); expect((await rd).lastReadSeq).toBe(1); expect((await b.as('get', '/conversations/unread')).body.count).toBe(0);
    const off = next<{ online: boolean }>(sa, 'presence'); sb.disconnect(); expect((await off).online).toBe(false); sa.disconnect();
  });
  it('keeps one copy when a message is retried, and syncs what was missed offline', async () => {
    const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; const m = say('once'); const r = await Promise.all([1, 2, 3].map(() => a.as('post', `/conversations/${c.id}/messages`, m))); expect(new Set(r.map((x) => x.body.id)).size).toBe(1);
    const last = r[0]!.body.seq; for (const t of ['m1', 'm2', 'm3']) await a.as('post', `/conversations/${c.id}/messages`, say(t)); expect((await b.as('get', `/conversations/${c.id}/messages?after=${last}`)).body.items.map((x: { text: string }) => x.text)).toEqual(['m1', 'm2', 'm3']);
  });
  it('gives every message its own position under load', async () => { const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; const r = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).as('post', `/conversations/${c.id}/messages`, say(`p${i}`)))); expect(r.every((x) => x.status === 201)).toBe(true); expect(new Set(r.map((x) => x.body.seq)).size).toBe(20); });
  it('keeps outsiders out', async () => { const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; for (const [m, p, bd] of [['get', '', undefined], ['get', '/messages', undefined], ['post', '/messages', say('hi')], ['post', '/read', { seq: 1 }]] as const) expect((await x.as(m, `/conversations/${c.id}${p}`, bd)).status).toBe(404); const sx = await join(x), sa = await join(a); const quiet = silent(sa, 'typing'); sx.emit('typing', { conversationId: c.id, typing: true }); expect(await quiet).toBe(true); });
  it('lets only the sender edit or delete', async () => { const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; const m = (await a.as('post', `/conversations/${c.id}/messages`, say('tpyo'))).body; expect((await b.as('patch', `/conversations/messages/${m.id}`, { text: 'no' })).status).toBe(403); expect((await a.as('patch', `/conversations/messages/${m.id}`, { text: 'typo' })).body).toMatchObject({ text: 'typo' }); await a.as('delete', `/conversations/messages/${m.id}`); expect((await b.as('get', `/conversations/${c.id}/messages?limit=1`)).body.items[0]).toMatchObject({ deleted: true, text: '' }); });
  it('sends strangers to requests, limits them, and hides read receipts until accepted', async () => {
    const c = (await x.as('post', '/conversations', { memberIds: [a.id] })).body; expect((await a.as('get', '/conversations?box=requests')).body.items).toHaveLength(0); await x.as('post', `/conversations/${c.id}/messages`, say('hi, stranger')); expect((await a.as('get', '/conversations?box=requests')).body.items[0]).toMatchObject({ id: c.id, request: true }); expect((await a.as('get', '/conversations')).body.items.some((i: { id: string }) => i.id === c.id)).toBe(false);
    await a.as('post', `/conversations/${c.id}/read`, { seq: 1 }); expect((await x.as('get', `/conversations/${c.id}`)).body.members.find((m: { id: string }) => m.id === a.id).lastReadSeq).toBe(0); await x.as('post', `/conversations/${c.id}/messages`, say('2')); await x.as('post', `/conversations/${c.id}/messages`, say('3')); expect((await x.as('post', `/conversations/${c.id}/messages`, say('4'))).body.error.code).toBe('request_pending');
    await a.as('post', `/conversations/${c.id}/accept`); expect((await x.as('post', `/conversations/${c.id}/messages`, say('4'))).status).toBe(201);
  });
  it('respects message settings, age defaults and blocks', async () => {
    const t = await signup('teeny', { dob: `${new Date().getFullYear() - 14}-01-01` }); expect((await x.as('post', '/conversations', { memberIds: [t.id] })).body.error.code).toBe('messages_restricted');
    const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; await b.as('post', `/users/${a.id}/block`); expect((await a.as('post', `/conversations/${c.id}/messages`, say('hey'))).status).toBe(403); await b.as('delete', `/users/${a.id}/block`);
  });
  it('shows a shared post only to members who may see it', async () => {
    const p = await signup('pvt'); await p.as('patch', '/users/me', { isPrivate: true }); await a.as('post', `/users/${p.id}/follow`); await p.as('post', `/users/me/follow-requests/${a.id}`); const post = (await p.as('post', '/posts', text('followers only'))).body;
    const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body; const sb = await join(b); const got = next<{ sharedPost: unknown }>(sb, 'message:new'); const sent = await a.as('post', `/conversations/${c.id}/messages`, say('look', { sharedPostId: post.id })); expect(sent.body.sharedPost.id).toBe(post.id); expect((await got).sharedPost).toBeNull();
  });
  it('sends photos through signed links and removes the file with the message', async () => {
    const c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body, up = (await uploadFile(a, await png(), 'a.jpg', 'chat')).body; expect(up.url).toMatch(/^\/api\/chat-media\//);
    expect((await a.as('post', '/posts', { kind: 'image', mediaIds: [up.id] })).body.error.code).toBe('media_missing'); expect((await b.as('post', `/conversations/${c.id}/messages`, say('', { mediaId: up.id }))).body.error.code).toBe('media_missing');
    const pub = (await uploadFile(a, await png())).body; expect((await a.as('post', `/conversations/${c.id}/messages`, say('', { mediaId: pub.id }))).status).toBe(400);
    const sb = await join(b), got = next<{ photo: { url: string; thumbUrl: string } }>(sb, 'message:new'), m = await a.as('post', `/conversations/${c.id}/messages`, say('', { mediaId: up.id })); expect(m.status).toBe(201); const photo = (await got).photo;
    const ok = await fetch(url + photo.url); expect(ok.status).toBe(200); expect(ok.headers.get('content-type')).toBe('image/webp'); expect((await ok.arrayBuffer()).byteLength).toBeGreaterThan(50);
    expect((await fetch(url + photo.url.split('?')[0])).status).toBe(403); expect((await fetch(url + photo.url.replace('/full', '/thumb'))).status).toBe(403); expect((await fetch(url + photo.url.replace(/e=\d+/, 'e=1'))).status).toBe(403); expect((await fetch(url + photo.url.replace(/e=\d+/, 'e=99999999999'))).status).toBe(403);
    const root = resolve('storage-test'), key = (await Media.findById(up.id).lean())!.keys[0]!; expect(existsSync(resolve(root, key))).toBe(true);
    for (const p of [`/media/${key}`, `/media/u/../${key}`, `/media/u/%2e%2e/${key}`, `/media/u/..%2f${key}`]) expect((await fetch(url + p)).status).not.toBe(200);
    expect((await b.as('get', '/conversations')).body.items.find((i: { id: string }) => i.id === c.id).lastMessage.photo.id).toBe(up.id);
    await a.as('delete', `/conversations/messages/${m.body.id}`); expect((await fetch(url + photo.url)).status).toBe(404); expect(existsSync(resolve(root, key))).toBe(false);
  });
  it('keeps photos from strangers out until they are accepted', async () => {
    const s = await signup('snapper'), c = (await s.as('post', '/conversations', { memberIds: [a.id] })).body, up = (await uploadFile(s, await png(), 'a.jpg', 'chat')).body; expect((await s.as('post', `/conversations/${c.id}/messages`, say('', { mediaId: up.id }))).body.error.code).toBe('photos_after_accept');
    const g = (await s.as('post', '/conversations', { memberIds: [a.id, b.id], title: 'Ads' })).body; expect((await s.as('post', `/conversations/${g.id}/messages`, say('', { mediaId: up.id }))).status).toBe(201);
    expect((await a.as('get', `/conversations/${g.id}/messages`)).body.items[0].photo).toBeNull(); expect((await a.as('get', '/conversations?box=requests')).body.items.find((i: { id: string }) => i.id === g.id).lastMessage.photo).toBeNull(); await a.as('post', `/conversations/${g.id}/accept`); expect((await a.as('get', `/conversations/${g.id}/messages`)).body.items[0].photo.id).toBe(up.id);
  });
  it('keeps a reported photo until a moderator decides', async () => {
    const mod = await signup('photomod', { role: 'moderator' }), c = (await a.as('post', '/conversations', { memberIds: [b.id] })).body, up = (await uploadFile(a, await png(), 'a.jpg', 'chat')).body, m = (await a.as('post', `/conversations/${c.id}/messages`, say('', { mediaId: up.id }))).body;
    await b.as('post', '/reports', { targetType: 'message', targetId: m.id, reason: 'nudity' }); await a.as('delete', `/conversations/messages/${m.id}`); const r = (await mod.as('get', '/admin/reports')).body.items.find((x: { targetId: string }) => x.targetId === m.id); expect((await fetch(url + r.photoUrl)).status).toBe(200);
    await mod.as('post', '/admin/reports/resolve', { targetType: 'message', targetId: m.id, action: 'dismiss' }); expect((await fetch(url + r.photoUrl)).status).toBe(404);
  });
  it('runs groups and keeps an admin when one leaves', async () => { const g = (await a.as('post', '/conversations', { memberIds: [b.id, x.id], title: 'Trio' })).body; expect(g.members).toHaveLength(3); await b.as('post', `/conversations/${g.id}/messages`, say('yo')); await a.as('delete', `/conversations/${g.id}`); const after = (await b.as('get', `/conversations/${g.id}`)).body; expect(after.members).toHaveLength(2); expect(after.members.some((m: { role: string }) => m.role === 'admin')).toBe(true); expect((await a.as('get', `/conversations/${g.id}`)).status).toBe(404); });
  it('drops the socket when the session ends', async () => { const s = await join(b); const gone = next(s, 'disconnect'); await b.as('post', '/auth/logout'); await gone; });
});
