import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { closeRedis, redis } from '../src/config/redis.js';
import { closeQueues } from '../src/jobs/queues.js';
import { startWorkers } from '../src/jobs/worker.js';
import { User } from '../src/models/index.js';
import { ensureFlags } from '../src/services/flags.js';
import { createSockets } from '../src/sockets/index.js';
export let http: Server; export let url = '';
let sockets: ReturnType<typeof createSockets>, stopWorkers: (() => Promise<void>) | null = null;
export async function boot(workers = false) {
  await connectDb();
  if (!mongoose.connection.name.endsWith('_test')) throw new Error('Refusing to erase a database whose name does not end in _test');
  for (const m of Object.values(mongoose.models)) await m.deleteMany({});
  await redis.flushdb(); await ensureFlags();
  http = createServer(createApp()); sockets = createSockets(http);
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  if (workers) stopWorkers = await startWorkers();
}
export async function shutdown() { await sockets.close(); await stopWorkers?.(); await closeQueues(); http.close(); await disconnectDb(); closeRedis(); }
let n = 0; const ip = () => `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
export const call = (method: Method, path: string, body?: object, token?: string) => { n++; const r = request(http)[method](`/api${path}`).set('X-Forwarded-For', ip()); if (token) r.set('Authorization', `Bearer ${token}`); return body ? r.send(body) : r; };
export interface TestUser { id: string; username: string; token: string; refresh: string; email: string; as: (m: Method, p: string, b?: object) => request.Test }
export async function signup(username: string, o: { dob?: string; verify?: boolean; role?: string } = {}): Promise<TestUser> {
  const email = `${username}@example.com`;
  const r = await call('post', '/auth/register', { email, password: 'correct-horse-1', username, displayName: username.toUpperCase(), dateOfBirth: o.dob ?? '1998-04-02' });
  if (r.status !== 201) throw new Error(JSON.stringify(r.body));
  const token = r.body.accessToken as string;
  if (o.verify !== false) { const v = await call('post', '/auth/verify-email', { code: r.body.devCode }, token); if (v.status !== 200) throw new Error(JSON.stringify(v.body)); }
  const me = await call('get', '/users/me', undefined, token);
  if (o.role) await User.updateOne({ _id: me.body.id }, { role: o.role });
  return { id: me.body.id, username, token, refresh: r.body.refreshToken, email, as: (m, p, b) => call(m, p, b, token) };
}
export const png = (color = '#8B5CF6') => sharp({ create: { width: 640, height: 480, channels: 3, background: color } }).withExif({ IFD0: { Copyright: 'secret-location-note' } }).jpeg().toBuffer();
export const uploadFile = (u: TestUser, buf: Buffer | string, name = 'a.jpg', purpose = 'post') => { n++; return request(http).post(`/api/media?purpose=${purpose}`).set('X-Forwarded-For', ip()).set('Authorization', `Bearer ${u.token}`).attach('file', buf, name); };
export const text = (t: string, more: object = {}) => ({ kind: 'text', text: t, ...more });
export const until = async <T>(fn: () => Promise<T | null | false | undefined>, ms = 20_000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 100)); } };
