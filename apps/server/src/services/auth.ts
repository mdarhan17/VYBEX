import type { z } from 'zod';
import { ageOn } from '@vybex/shared';
import type { loginBody, registerBody, socialBody } from '@vybex/validation';
import { isDuplicate } from '../config/db.js';
import { Post, Profile, User, VerificationCode } from '../models/index.js';
import { hashCode, hashPassword, safeEqual, sixDigits, verifyPassword } from '../utils/crypto.js';
import { AppError, badRequest, conflict, forbidden, unauthorized } from '../utils/errors.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { sendCode } from './email.js';
import { revokeAll, startSession } from './tokens.js';
import { checkSecondFactor } from './twoFactor.js';
import { verifySocial } from './social.js';
type Purpose = 'verify_email' | 'reset_password';
const RESERVED = new Set(['admin', 'administrator', 'vybex', 'support', 'help', 'moderator', 'system', 'official', 'unavailable', 'settings', 'api', 'root', 'me']);

export const usernameTaken = async (u: string) => RESERVED.has(u) || Boolean(await Profile.exists({ username: u }));

async function issueCode(userId: string, to: string, purpose: Purpose) {
  const code = sixDigits();
  await VerificationCode.findOneAndUpdate({ userId, purpose }, { hash: hashCode(`${purpose}:${userId}`, code), attempts: 0, expiresAt: new Date(Date.now() + 15 * 60_000) }, { upsert: true });
  return sendCode(to, purpose, code);
}
async function consumeCode(userId: string, purpose: Purpose, code: string) {
  // The attempt is counted before the comparison, so parallel guesses cannot get around the limit.
  const row = await VerificationCode.findOneAndUpdate({ userId, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }).lean();
  if (!row || !safeEqual(row.hash, hashCode(`${purpose}:${userId}`, code))) throw badRequest('That code is wrong or has expired', 'code_invalid');
  const { deletedCount } = await VerificationCode.deleteOne({ _id: row._id, hash: row.hash });
  if (!deletedCount) throw badRequest('That code is wrong or has expired', 'code_invalid');
}

async function createAccount(a: { email: string; username: string; displayName: string; dateOfBirth: string; passwordHash?: string; emailVerified?: boolean; googleSub?: string; appleSub?: string }) {
  if (await usernameTaken(a.username)) throw conflict('That username is taken', 'username_taken');
  const dob = new Date(`${a.dateOfBirth}T00:00:00Z`), minor = ageOn(dob) < 18;
  let user;
  try {
    user = await User.create({ email: a.email, passwordHash: a.passwordHash ?? null, dateOfBirth: dob, emailVerified: a.emailVerified ?? false, ...(a.googleSub ? { googleSub: a.googleSub } : {}), ...(a.appleSub ? { appleSub: a.appleSub } : {}) });
  } catch (e) { if (isDuplicate(e)) throw conflict('An account with that email already exists', 'email_taken'); throw e; }
  try {
    // People under 18 start private, can only be messaged by people they follow, and do not show when they are active.
    await Profile.create({ _id: user._id, username: a.username, displayName: a.displayName, isPrivate: minor, privacy: { messages: minor ? 'following' : 'everyone', showActivity: !minor, personalization: true, pushEnabled: false } });
  } catch (e) {
    await User.deleteOne({ _id: user._id });
    if (isDuplicate(e)) throw conflict('That username is taken', 'username_taken');
    throw e;
  }
  return user;
}
export async function register(b: z.output<typeof registerBody>, device?: string) {
  const user = await createAccount({ ...b, passwordHash: await hashPassword(b.password) });
  const id = String(user._id);
  const mail = await issueCode(id, b.email, 'verify_email');
  return { ...(await startSession(id, device)), ...mail };
}
/** Accounts waiting for deletion come back when their owner logs in. */
async function admit(u: { _id: unknown; status: string; suspendedReason?: string | null }) {
  const id = String(u._id);
  if (u.status === 'suspended') throw forbidden(`This account is suspended. Reason: ${u.suspendedReason ?? 'not given'}`, 'account_suspended');
  if (u.status === 'deleting') {
    await User.updateOne({ _id: id }, { status: 'active', deleteAfter: null });
    await Promise.all([Profile.updateOne({ _id: id }, { active: true }), Post.updateMany({ authorId: id }, { hidden: false })]);
    return { restored: true };
  }
  return { restored: false };
}
export async function login(b: z.output<typeof loginBody>) {
  await rateLimit('login-id', b.identifier, 10, 600);
  const user = b.identifier.includes('@') ? await User.findOne({ email: b.identifier }).lean()
    : await Profile.findOne({ username: b.identifier }, '_id').lean().then((p) => (p ? User.findById(p._id).lean() : null));
  if (!(await verifyPassword(user?.passwordHash, b.password)) || !user) throw unauthorized('Wrong email, username or password', 'invalid_credentials');
  await checkSecondFactor(user, b.otp);
  const r = await admit(user);
  return { ...(await startSession(String(user._id), b.deviceName)), ...r };
}
export async function socialLogin(provider: 'google' | 'apple', b: z.output<typeof socialBody>, device?: string) {
  const who = await verifySocial(provider, b.idToken);
  const field = provider === 'google' ? 'googleSub' : 'appleSub';
  let user = await User.findOne({ [field]: who.sub }).lean();
  if (!user) {
    const same = await User.findOne({ email: who.email }).lean();
    // Link only when the email was already proven here. Otherwise someone could register your address first and share the account.
    if (same && !same.emailVerified) throw conflict('Log in with your password and verify your email before linking', 'link_requires_verification');
    if (same) { await User.updateOne({ _id: same._id }, { [field]: who.sub }); user = same; }
    else {
      if (!b.username || !b.dateOfBirth) throw new AppError(422, 'signup_details_required', 'Choose a username and add your date of birth to finish');
      user = (await createAccount({ email: who.email, username: b.username, displayName: who.name || b.username, dateOfBirth: b.dateOfBirth, emailVerified: true, [field]: who.sub })).toObject();
    }
  }
  await checkSecondFactor(user, b.otp);
  const r = await admit(user);
  return { ...(await startSession(String(user._id), device)), ...r };
}
export async function resendVerification(userId: string) {
  const u = await User.findById(userId).lean();
  if (!u || u.emailVerified) throw badRequest('Your email is already verified', 'already_verified');
  return issueCode(userId, u.email, 'verify_email');
}
export async function verifyEmail(userId: string, code: string) { await consumeCode(userId, 'verify_email', code); await User.updateOne({ _id: userId }, { emailVerified: true }); return { emailVerified: true }; }
/** The reply is the same whether or not the address has an account. */
export async function forgotPassword(email: string) {
  await rateLimit('forgot-id', email, 5, 3600);
  const u = await User.findOne({ email, status: { $ne: 'suspended' } }).lean();
  return { sent: true, ...(u ? await issueCode(String(u._id), email, 'reset_password') : {}) };
}
export async function resetPassword(email: string, code: string, password: string) {
  const u = await User.findOne({ email }).lean();
  if (!u) throw badRequest('That code is wrong or has expired', 'code_invalid');
  await consumeCode(String(u._id), 'reset_password', code);
  await User.updateOne({ _id: u._id }, { passwordHash: await hashPassword(password), emailVerified: true });
  await revokeAll(String(u._id));
  return { reset: true };
}
