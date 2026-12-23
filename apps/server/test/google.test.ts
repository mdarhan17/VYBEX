import { exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
const box = vi.hoisted(() => { process.env.GOOGLE_CLIENT_IDS = 'our-client'; return { jwk: null as unknown }; });
// Only the download of Google's public keys is replaced. Signature, audience, issuer and expiry checks are the real ones.
vi.mock('jose', async (load) => { const j = await load<typeof import('jose')>(); return { ...j, createRemoteJWKSet: () => async (h: never, t: never) => j.createLocalJWKSet({ keys: [box.jwk as JWK] })(h, t) }; });
const { boot, call, shutdown, signup } = await import('./helpers.js');
const good = await generateKeyPair('RS256'), evil = await generateKeyPair('RS256');
beforeAll(async () => { box.jwk = { ...(await exportJWK(good.publicKey)), alg: 'RS256' }; await boot(); }); afterAll(shutdown);
const token = (email: string, o: { sub?: string; aud?: string; iss?: string; verified?: boolean; key?: typeof good.privateKey; exp?: string } = {}) => new SignJWT({ email, email_verified: o.verified ?? true, name: 'Gee' }).setProtectedHeader({ alg: 'RS256' }).setSubject(o.sub ?? email).setAudience(o.aud ?? 'our-client').setIssuer(o.iss ?? 'https://accounts.google.com').setIssuedAt().setExpirationTime(o.exp ?? '1h').sign(o.key ?? good.privateKey);
const go = async (idToken: string, more = {}) => call('post', '/auth/google', { idToken, ...more });
const extra = { username: 'gee', dateOfBirth: '1999-01-01' };
it('asks a new person for a username and age, then signs them up and back in', async () => {
  const t = await token('gee@example.com'); expect((await go(t)).body.error.code).toBe('signup_details_required'); const r = await go(t, extra); expect(r.status).toBe(200);
  const me = (await call('get', '/users/me', undefined, r.body.accessToken)).body; expect(me).toMatchObject({ username: 'gee', emailVerified: true, hasPassword: false }); expect((await go(await token('gee@example.com'))).status).toBe(200);
  expect((await call('get', '/config')).body.auth).toMatchObject({ google: true, googleClientId: 'our-client' }); expect((await call('post', '/users/me/delete', {}, r.body.accessToken)).status).toBe(204);
});
it('refuses tokens that are forged, expired, for another app, or without a verified email', async () => { for (const o of [{ key: evil.privateKey }, { aud: 'other' }, { iss: 'https://evil.example' }, { verified: false }, { exp: '-1m' }]) expect((await go(await token('x@example.com', o), { ...extra, username: 'xx1' })).body.error.code).toBe('social_invalid'); });
it('links only to accounts whose email was proven', async () => { const v = await signup('proven'); const r = await go(await token(v.email)); expect((await call('get', '/users/me', undefined, r.body.accessToken)).body.id).toBe(v.id); const u = await signup('unproven', { verify: false }); expect((await go(await token(u.email))).body.error.code).toBe('link_requires_verification'); });
