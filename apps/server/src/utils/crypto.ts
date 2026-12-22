import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { env } from '../config/env.js';
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
export const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const hashCode = (scope: string, code: string) => createHmac('sha256', env.CODE_SECRET).update(`${scope}:${code}`).digest('hex');
export const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const hashPassword = (p: string) => argon2.hash(p, { type: argon2.argon2id });
let dummy: Promise<string> | null = null;
/** Always runs a hash comparison, so response time does not reveal whether an account exists. */
export async function verifyPassword(hash: string | null | undefined, p: string) {
  const h = hash ?? (await (dummy ??= hashPassword('no-such-account-0')));
  const ok = await argon2.verify(h, p);
  return ok && Boolean(hash);
}
