import type { Request } from 'express';
import type { Role } from '@vybex/shared';
import { redis } from '../config/redis.js';
import { verifyAccess } from '../services/tokens.js';
import { unauthorized } from '../utils/errors.js';
import { User } from '../models/user.js';
export interface AuthUser { id: string; sid: string; role: Role; emailVerified: boolean }

export async function userFromToken(token: string): Promise<AuthUser> {
  const c = await verifyAccess(token);
  if (await redis.exists(`revoked:${c.sid}`)) throw unauthorized('Your session has ended. Log in again.', 'session_revoked');
  // Role and status come from the database, so a demotion or suspension applies at once.
  const u = await User.findById(c.sub, 'role status emailVerified').lean();
  if (!u || u.status !== 'active') throw unauthorized('This account is not active.', 'account_inactive');
  return { id: c.sub, sid: c.sid, role: u.role, emailVerified: u.emailVerified };
}
export async function authenticate(req: Request, required: boolean): Promise<AuthUser | null> {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) { if (required) throw unauthorized(); return null; }
  return userFromToken(h.slice(7));
}
