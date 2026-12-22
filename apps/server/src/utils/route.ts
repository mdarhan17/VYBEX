import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type { Role } from '@vybex/shared';
import { authenticate, type AuthUser } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { AppError, forbidden } from './errors.js';

type Auth = 'none' | 'optional' | 'user' | 'verified' | 'moderator' | 'admin';
type S = z.ZodType;
interface Ctx<P, Q, B, A> { params: P; query: Q; body: B; user: A; req: Request; res: Response }
export interface RouteDef {
  method: 'get' | 'post' | 'patch' | 'put' | 'delete'; path: string; tag: string; summary: string; auth: Auth;
  params?: S; query?: S; body?: S; status: number; multipart: boolean;
}
export const registry: RouteDef[] = [];
const RANK: Record<Role, number> = { user: 0, moderator: 1, admin: 2 };
const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');

function parse(schema: S, value: unknown, where: string) {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  throw new AppError(400, 'validation_error', fields[0]?.message ?? `Invalid ${where}`, fields);
}

export function createRoutes(tag: string) {
  const router = Router();
  function add<P extends S = z.ZodObject<Record<string, z.ZodString>>, Q extends S = z.ZodUndefined, B extends S = z.ZodUndefined, A extends Auth = 'user'>(
    method: RouteDef['method'], path: string, summary: string,
    o: { auth?: A; params?: P; query?: Q; body?: B; status?: number; limit?: { max: number; perSec: number; by?: 'ip' | 'user' }; pre?: ((q: Request, s: Response, n: NextFunction) => void)[]; multipart?: boolean },
    handler: (c: Ctx<z.output<P>, z.output<Q>, z.output<B>, A extends 'none' | 'optional' ? AuthUser | null : AuthUser>) => Promise<unknown>,
  ) {
    const auth = (o.auth ?? 'user') as Auth;
    const names = [...path.matchAll(/:(\w+)/g)].map((m) => m[1]!);
    const params = o.params ?? (names.length ? z.object(Object.fromEntries(names.map((n) => [n, id]))) : undefined);
    registry.push({ method, path, tag, summary, auth, params, query: o.query, body: o.body, status: o.status ?? 200, multipart: o.multipart ?? false });
    router[method](path, async (req: Request, res: Response, next: NextFunction) => {
      try {
        const user = auth === 'none' ? null : await authenticate(req, auth !== 'optional');
        if (auth === 'moderator' || auth === 'admin') { if (RANK[user!.role] < RANK[auth]) throw forbidden(); }
        if (auth === 'verified' && !user!.emailVerified) throw forbidden('Verify your email first', 'email_unverified');
        const l = o.limit ?? { max: 240, perSec: 60 };
        await rateLimit(`${method}:${tag}${path}`, l.by === 'ip' || !user ? `ip:${req.ip}` : `u:${user.id}`, l.max, l.perSec, res);
        for (const mw of o.pre ?? []) await new Promise<void>((ok, no) => mw(req, res, (e?: unknown) => (e ? no(e) : ok())));
        const out = await handler({
          params: params ? parse(params, req.params, 'address') : {}, query: o.query ? parse(o.query, req.query, 'query') : undefined,
          body: o.body ? parse(o.body, req.body ?? {}, 'body') : undefined, user, req, res,
        } as never);
        if (res.headersSent) return;
        if (out === undefined) res.status(204).end(); else res.status(o.status ?? 200).json(out);
      } catch (e) { next(e); }
    });
  }
  return { router, add };
}
