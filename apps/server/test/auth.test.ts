import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RefreshToken, User } from '../src/models/index.js';
import { boot, call, shutdown, signup, text } from './helpers.js';
beforeAll(() => boot()); afterAll(shutdown);
const body = (u: string) => ({ email: `${u}@example.com`, password: 'correct-horse-1', username: u, displayName: u, dateOfBirth: '1999-01-01' });
describe('accounts', () => {
  it('registers, blocks posting until the email is verified, then allows it', async () => {
    const u = await signup('newbie', { verify: false });
    expect((await u.as('post', '/posts', text('hello'))).body.error.code).toBe('email_unverified');
    const { devCode } = (await u.as('post', '/auth/verify-email/resend')).body;
    expect((await u.as('post', '/auth/verify-email', { code: devCode })).status).toBe(200);
    expect((await u.as('post', '/posts', text('hello'))).status).toBe(201);
  });
  it('refuses duplicates, reserved names and people under 13', async () => {
    await signup('taken');
    expect((await call('post', '/auth/register', { ...body('taken'), email: 'x@example.com' })).body.error.code).toBe('username_taken');
    expect((await call('post', '/auth/register', { ...body('other'), email: 'TAKEN@example.com' })).body.error.code).toBe('email_taken');
    expect((await call('get', '/auth/username/admin')).body.available).toBe(false);
    expect((await call('post', '/auth/register', { ...body('kid'), dateOfBirth: `${new Date().getFullYear() - 9}-01-01` })).status).toBe(400);
  });
  it('starts accounts under 18 as private', async () => { const t = await signup('teen', { dob: `${new Date().getFullYear() - 15}-01-01` }); const me = (await t.as('get', '/users/me')).body; expect(me.isPrivate).toBe(true); expect(me.privacy).toMatchObject({ messages: 'following', showActivity: false }); });
  it('logs in by email or username and gives one error for every failure', async () => {
    await signup('loggy');
    for (const identifier of ['loggy', 'LOGGY@example.com']) expect((await call('post', '/auth/login', { identifier, password: 'correct-horse-1' })).status).toBe(200);
    const a = await call('post', '/auth/login', { identifier: 'loggy', password: 'wrong' }), b = await call('post', '/auth/login', { identifier: 'ghost', password: 'wrong' });
    expect(a.status).toBe(401); expect(a.body).toEqual(b.body);
  });
  it('limits password guesses per account, even from many addresses', async () => { await signup('target'); let last = 0; for (let i = 0; i < 12; i++) last = (await call('post', '/auth/login', { identifier: 'target', password: `bad${i}` })).status; expect(last).toBe(429); });
  it('rejects query operators in place of text', async () => { expect((await call('post', '/auth/login', { identifier: { $gt: '' }, password: { $gt: '' } })).status).toBe(400); });
});
describe('sessions', () => {
  it('rotates refresh tokens and ends the session when an old one is reused', async () => {
    const u = await signup('rota');
    const r1 = await call('post', '/auth/refresh', { refreshToken: u.refresh }); expect(r1.status).toBe(200);
    await RefreshToken.updateMany({ usedAt: { $ne: null } }, { usedAt: new Date(Date.now() - 60_000) });
    expect((await call('post', '/auth/refresh', { refreshToken: u.refresh })).body.error.code).toBe('refresh_reused');
    expect((await call('post', '/auth/refresh', { refreshToken: r1.body.refreshToken })).status).toBe(401);
    expect((await call('get', '/users/me', undefined, r1.body.accessToken)).status).toBe(401);
  });
  it('stores only hashes of refresh tokens', async () => { const u = await signup('hashy'); expect(await RefreshToken.exists({ hash: u.refresh })).toBeNull(); });
  it('ends access at once after logout', async () => { const u = await signup('leaver'); await u.as('post', '/auth/logout'); expect((await u.as('get', '/users/me')).status).toBe(401); });
  it('logs out other devices only, and never touches someone else', async () => {
    const u = await signup('multi'), other = await signup('bystander'); const second = (await call('post', '/auth/login', { identifier: 'multi', password: 'correct-horse-1' })).body.accessToken;
    const sid = (await other.as('get', '/auth/sessions')).body.items[0].id; expect((await u.as('delete', `/auth/sessions/${sid}`)).status).toBe(404);
    expect((await u.as('delete', '/auth/sessions/others')).status).toBe(204); expect((await call('get', '/users/me', undefined, second)).status).toBe(401); expect((await u.as('get', '/users/me')).status).toBe(200);
  });
});
describe('password reset', () => {
  it('works once, ends sessions, and does not reveal who has an account', async () => {
    const u = await signup('forget'); const r = await call('post', '/auth/forgot-password', { email: u.email }); const ghost = await call('post', '/auth/forgot-password', { email: 'nobody@example.com' });
    expect(ghost.status).toBe(200); expect(ghost.body).toEqual({ sent: true });
    const reset = () => call('post', '/auth/reset-password', { email: u.email, code: r.body.devCode, password: 'brand-new-pass-2' });
    expect((await reset()).status).toBe(200); expect((await reset()).status).toBe(400); expect((await u.as('get', '/users/me')).status).toBe(401);
    expect((await call('post', '/auth/login', { identifier: 'forget', password: 'brand-new-pass-2' })).status).toBe(200);
  });
  it('stops after five wrong codes, even when guessed in parallel', async () => {
    const u = await signup('guess'); const { devCode } = (await call('post', '/auth/forgot-password', { email: u.email })).body; const wrong = devCode === '111111' ? '222222' : '111111';
    await Promise.all(Array.from({ length: 8 }, () => call('post', '/auth/reset-password', { email: u.email, code: wrong, password: 'brand-new-pass-2' })));
    expect((await call('post', '/auth/reset-password', { email: u.email, code: devCode, password: 'brand-new-pass-2' })).status).toBe(400);
  });
});
describe('leaving', () => {
  it('hides a deleted account and brings it back on login', async () => {
    const u = await signup('goner'), w = await signup('watcher'); const p = (await u.as('post', '/posts', text('last words'))).body;
    expect((await u.as('post', '/users/me/delete', { password: 'wrong' })).status).toBe(401); expect((await u.as('post', '/users/me/delete', { password: 'correct-horse-1' })).status).toBe(204);
    expect((await w.as('get', '/users/by-name/goner')).status).toBe(404); expect((await w.as('get', `/posts/${p.id}`)).status).toBe(404);
    expect((await call('post', '/auth/login', { identifier: 'goner', password: 'correct-horse-1' })).body.restored).toBe(true); expect((await w.as('get', `/posts/${p.id}`)).status).toBe(200);
  });
  it('exports data without the password hash', async () => { const u = await signup('exporter'); await u.as('post', '/posts', text('mine')); const r = await u.as('get', '/users/me/export'); expect(r.body.posts).toHaveLength(1); expect(JSON.stringify(r.body)).not.toContain('argon2'); });
  it('says plainly when Google sign-in is not set up', async () => { expect((await call('post', '/auth/google', { idToken: 'x'.repeat(40) })).body.error.code).toBe('provider_not_configured'); });
  it('uses the role in the database, not one from a token', async () => { const u = await signup('wannabe'); expect((await u.as('get', '/admin/stats')).status).toBe(403); await User.updateOne({ _id: u.id }, { role: 'moderator' }); expect((await u.as('get', '/admin/stats')).status).toBe(200); expect((await u.as('get', '/admin/flags')).status).toBe(403); });
});
