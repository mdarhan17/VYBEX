import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { ApiErrorBody, Media } from '@vybex/shared';

/** Order: EXPO_PUBLIC_API_URL, then the computer that serves the app during development. */
function findBase() {
  const set = process.env.EXPO_PUBLIC_API_URL;
  if (set) return set.replace(/\/$/, '');
  if (!__DEV__ && Platform.OS !== 'web') throw new Error('Set EXPO_PUBLIC_API_URL before you make a release build.');
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? (Platform.OS === 'android' ? '10.0.2.2' : 'localhost')}:4000`;
}
export const API = findBase();
export const mediaUrl = (u: string | null | undefined) => (!u ? undefined : /^https?:/.test(u) ? u : API + u);

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
  get offline() { return this.status === 0; }
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something broke. Try again.');

interface Tokens { accessToken: string; refreshToken: string }
const KEY = 'vybex.tokens';
/** Phones use the Keychain or Keystore. The browser preview has neither, so it uses localStorage and is for development only. */
const vault = Platform.OS === 'web'
  ? { get: async () => localStorage.getItem(KEY), set: async (v: string) => localStorage.setItem(KEY, v), clear: async () => localStorage.removeItem(KEY) }
  : { get: () => SecureStore.getItemAsync(KEY), set: (v: string) => SecureStore.setItemAsync(KEY, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }), clear: () => SecureStore.deleteItemAsync(KEY) };
let tokens: Tokens | null = null;
let onSignedOut: () => void = () => undefined;
export const setSignedOutHandler = (f: () => void) => { onSignedOut = f; };
export const accessToken = () => tokens?.accessToken ?? null;
export async function loadTokens() { try { const s = await vault.get(); tokens = s ? (JSON.parse(s) as Tokens) : null; } catch { tokens = null; } return Boolean(tokens); }
export async function saveTokens(t: Tokens) { tokens = { accessToken: t.accessToken, refreshToken: t.refreshToken }; await vault.set(JSON.stringify(tokens)); }
export async function clearTokens() { tokens = null; await vault.clear(); }

async function raw<T>(method: string, path: string, body?: unknown, token?: string | null): Promise<T> {
  let res: Response;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), path.startsWith('/ai') ? 60_000 : 20_000);
  try {
    res = await fetch(`${API}/api${path}`, { method, signal: stop.signal, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(0, 'offline', 'No connection to VYBEX. Check your internet and try again.'); } finally { clearTimeout(timer); }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) { const e = (data as ApiErrorBody | null)?.error; throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? 'Something broke. Try again.'); }
  return data as T;
}
let refreshing: Promise<void> | null = null;
/** Parallel requests share one refresh, because each refresh token works only once. */
export function refreshTokens() {
  return (refreshing ??= (async () => {
    try { if (!tokens) throw new ApiError(401, 'unauthorized', 'Log in again'); await saveTokens(await raw<Tokens>('POST', '/auth/refresh', { refreshToken: tokens.refreshToken })); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { await clearTokens(); onSignedOut(); } throw e; }
  })().finally(() => { refreshing = null; }));
}
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const used = tokens?.accessToken;
  try { return await raw<T>(method, path, body, used); } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !used || path === '/auth/login') throw e;
    if (e.code === 'invalid_credentials') throw e;
    if (used === tokens?.accessToken) await refreshTokens();
    return raw<T>(method, path, body, tokens?.accessToken);
  }
}
export const api = {
  get: <T,>(p: string) => request<T>('GET', p), post: <T = void,>(p: string, b?: unknown) => request<T>('POST', p, b), patch: <T,>(p: string, b: unknown) => request<T>('PATCH', p, b),
  put: <T = void,>(p: string, b: unknown) => request<T>('PUT', p, b), del: <T = void,>(p: string) => request<T>('DELETE', p),
};
export const qs = (o: Record<string, string | number | null | undefined>) => { const s = Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&'); return s ? `?${s}` : ''; };

export interface LocalFile { uri: string; name: string; mime: string; type: 'image' | 'video' | 'audio'; width: number; height: number; durationMs?: number | null }
export type Purpose = 'post' | 'chat' | 'voice' | 'story' | 'snap';
/** XMLHttpRequest reports upload progress, which fetch does not. */
export async function upload(file: LocalFile, onProgress?: (p: number) => void, purpose: Purpose = 'post'): Promise<Media> {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(file.uri)).blob(), file.name);
  else form.append('file', { uri: file.uri, name: file.name, type: file.mime } as unknown as Blob);
  const send = () => new Promise<Media>((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${API}/api/media?purpose=${purpose}`); x.setRequestHeader('Authorization', `Bearer ${tokens?.accessToken}`); x.timeout = 10 * 60_000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onload = () => { let d: unknown = null; try { d = JSON.parse(x.responseText); } catch { /* handled below */ } const e = (d as ApiErrorBody | null)?.error; if (x.status === 201) ok(d as Media); else no(new ApiError(x.status, e?.code ?? 'error', e?.message ?? 'Upload failed. Try again.')); };
    x.onerror = x.ontimeout = () => no(new ApiError(0, 'offline', 'The upload stopped. Check your internet and try again.'));
    x.send(form);
  });
  try { return await send(); } catch (e) { if (!(e instanceof ApiError) || e.status !== 401) throw e; await refreshTokens(); return send(); }
}
