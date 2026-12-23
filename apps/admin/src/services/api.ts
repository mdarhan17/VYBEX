import type { ApiErrorBody } from '@vybex/shared';
/** Tokens stay in this tab only and disappear when it closes. */
const KEY = 'vybex.admin'; interface T { accessToken: string; refreshToken: string }
let tokens: T | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'), refreshing: Promise<boolean> | null = null; const gone = new Set<() => void>();
export const hasTokens = () => Boolean(tokens); export const onSignedOut = (f: () => void) => { gone.add(f); return () => { gone.delete(f); }; };
export const setTokens = (t: T | null) => { tokens = t && { accessToken: t.accessToken, refreshToken: t.refreshToken }; if (tokens) sessionStorage.setItem(KEY, JSON.stringify(tokens)); else sessionStorage.removeItem(KEY); };
export class ApiError extends Error { constructor(public status: number, message: string, public code = '') { super(message); } }
const raw = (m: string, p: string, b?: unknown) => fetch(`/api${p}`, { method: m, headers: { ...(b === undefined ? {} : { 'Content-Type': 'application/json' }), ...(tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) });
const refresh = () => (refreshing ??= (async () => { const r = await raw('POST', '/auth/refresh', { refreshToken: tokens?.refreshToken }); if (r.ok) setTokens(await r.json()); else { setTokens(null); gone.forEach((f) => f()); } return r.ok; })().finally(() => { refreshing = null; }));
export async function api<R = void>(method: string, path: string, body?: unknown): Promise<R> {
  let r: Response; try { r = await raw(method, path, body); if (r.status === 401 && tokens && path !== '/auth/login' && (await refresh())) r = await raw(method, path, body); } catch { throw new ApiError(0, 'The server did not answer. Check that it is running.'); }
  if (r.status === 204) return undefined as R; const d = await r.json().catch(() => null); if (!r.ok) throw new ApiError(r.status, (d as ApiErrorBody | null)?.error?.message ?? 'The server did not answer. Check that it is running.', (d as ApiErrorBody | null)?.error?.code); return d as R;
}
