import { jwtVerify, SignJWT } from 'jose';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { RefreshToken, Session } from '../models/user.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { unauthorized } from '../utils/errors.js';
import { disconnectSession } from '../sockets/hub.js';
const key = new TextEncoder().encode(env.JWT_SECRET);
const REUSE_GRACE_MS = 15_000;

export const signAccess = (userId: string, sid: string) =>
  new SignJWT({ sid }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('vybex').setAudience('vybex-app')
    .setIssuedAt().setExpirationTime(`${env.ACCESS_TTL_MIN}m`).sign(key);
export async function verifyAccess(token: string): Promise<{ sub: string; sid: string }> {
  try {
    const { payload } = await jwtVerify(token, key, { issuer: 'vybex', audience: 'vybex-app', algorithms: ['HS256'] });
    return { sub: payload.sub!, sid: String(payload.sid) };
  } catch { throw unauthorized('Your session has expired', 'token_expired'); }
}
const refreshExpiry = () => new Date(Date.now() + env.REFRESH_TTL_DAYS * 864e5);
async function pairFor(userId: string, sid: string) {
  const refreshToken = randomToken();
  await RefreshToken.create({ sessionId: sid, hash: sha256(refreshToken), expiresAt: refreshExpiry() });
  return { accessToken: await signAccess(userId, sid), refreshToken };
}
export async function startSession(userId: string, deviceName?: string) {
  const s = await Session.create({ userId, deviceName: deviceName || 'Unknown device', expiresAt: refreshExpiry() });
  return pairFor(userId, String(s._id));
}
/** Each refresh token works once. Using an old one again ends the whole session, because it means a copy exists. */
export async function rotate(refreshToken: string) {
  const hash = sha256(refreshToken);
  const row = await RefreshToken.findOneAndUpdate({ hash, usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() }).lean();
  let sessionId = row?.sessionId;
  if (!row) {
    const old = await RefreshToken.findOne({ hash }).lean();
    if (!old) throw unauthorized('Log in again', 'refresh_invalid');
    // A phone that lost the first reply may retry at once. After that, reuse counts as theft.
    if (!old.usedAt || Date.now() - +old.usedAt > REUSE_GRACE_MS) { await revokeSession(String(old.sessionId)); throw unauthorized('Log in again', 'refresh_reused'); }
    sessionId = old.sessionId;
  }
  const s = await Session.findOneAndUpdate({ _id: sessionId, revokedAt: null, expiresAt: { $gt: new Date() } }, { lastUsedAt: new Date(), expiresAt: refreshExpiry() }).lean();
  if (!s) throw unauthorized('Log in again', 'session_revoked');
  return pairFor(String(s.userId), String(s._id));
}
export async function revokeSession(sid: string) {
  await Session.updateOne({ _id: sid }, { revokedAt: new Date() });
  await RefreshToken.deleteMany({ sessionId: sid });
  await redis.set(`revoked:${sid}`, '1', 'EX', env.ACCESS_TTL_MIN * 60 + 60);
  disconnectSession(sid);
}
export async function revokeAll(userId: string, except?: string) {
  const rows = await Session.find({ userId, revokedAt: null, ...(except ? { _id: { $ne: except } } : {}) }, '_id').lean();
  for (const r of rows) await revokeSession(String(r._id));
}
