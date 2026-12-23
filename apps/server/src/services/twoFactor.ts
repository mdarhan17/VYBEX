import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import QR from 'qrcode';
import { env } from '../config/env.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { Profile, User } from '../models/index.js';
import { hashCode } from '../utils/crypto.js';
import { AppError, badRequest, conflict } from '../utils/errors.js';
// Losing or changing CODE_SECRET makes stored secrets unreadable, so people would need their backup codes.
const key = Buffer.from(hkdfSync('sha256', env.CODE_SECRET, '', 'vybex-totp', 32));
const seal = (s: string) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, c.update(s, 'utf8'), c.final(), c.getAuthTag()]).toString('base64'); };
const open = (s: string) => { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(-16)); return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'); };
const totp = (secret: string, label = '') => new TOTP({ issuer: 'VYBEX', label, secret: Secret.fromBase32(secret), digits: 6, period: 30 });
const step = (secret: string, code: string) => { const t = totp(secret), d = /^\d{6}$/.test(code) ? t.validate({ token: code, window: 1 }) : null; return d === null ? null : Math.floor(Date.now() / 30_000) + d; };
const clean = (c: string) => c.replace(/[\s-]/g, '').toLowerCase();

export async function setupTwoFactor(id: string) {
  const [u, p] = await Promise.all([User.findById(id).lean(), Profile.findById(id, 'username').lean()]);
  if (u?.totpSecret) throw conflict('Two-factor login is already on');
  const secret = new Secret({ size: 20 }).base32, uri = totp(secret, p!.username).toString();
  await User.updateOne({ _id: id }, { totpPending: seal(secret) });
  const { data, size } = QR.create(uri, { errorCorrectionLevel: 'M' }).modules;
  return { secret, uri, qr: Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => (data[y * size + x] ? '1' : '0')).join('')) };
}
export async function enableTwoFactor(id: string, code: string) {
  const u = await User.findById(id).lean();
  if (!u?.totpPending || u.totpSecret) throw badRequest('Start the setup again');
  const at = step(open(u.totpPending), clean(code));
  if (at === null) throw badRequest('That code is wrong. Check the time on your phone and try the newest code.', 'two_factor_invalid');
  const codes = Array.from({ length: 8 }, () => randomBytes(5).toString('hex'));
  await User.updateOne({ _id: id }, { totpSecret: u.totpPending, totpPending: null, totpLast: at, backupCodes: codes.map((c) => hashCode(`backup:${id}`, c)) });
  return { backupCodes: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) };
}
/** Accepts an app code or a backup code. Each works once. */
async function consume(id: string, code: string) {
  await rateLimit('2fa', id, 8, 600);
  const u = (await User.findById(id).lean())!, c = clean(code), at = step(open(u.totpSecret!), c);
  if (at !== null) return Boolean((await User.updateOne({ _id: id, totpLast: { $lt: at } }, { totpLast: at })).modifiedCount);
  return Boolean((await User.updateOne({ _id: id, backupCodes: hashCode(`backup:${id}`, c) }, { $pull: { backupCodes: hashCode(`backup:${id}`, c) } })).modifiedCount);
}
export async function checkSecondFactor(u: { _id: unknown; totpSecret?: string | null }, code?: string) {
  if (!u.totpSecret) return;
  if (!code) throw new AppError(401, 'two_factor_required', 'Enter the code from your authenticator app');
  if (!(await consume(String(u._id), code))) throw new AppError(401, 'two_factor_invalid', 'That code is wrong or was already used');
}
export async function disableTwoFactor(id: string, code: string) {
  if (!(await User.findById(id).lean())?.totpSecret) throw badRequest('Two-factor login is already off');
  if (!(await consume(id, code))) throw badRequest('That code is wrong or was already used', 'two_factor_invalid');
  await User.updateOne({ _id: id }, { totpSecret: null, totpPending: null, backupCodes: [], totpLast: 0 });
}
