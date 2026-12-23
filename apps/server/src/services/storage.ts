import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
export const storageRoot = resolve(env.STORAGE_DIR);
interface Driver { put(key: string, file: string, type: string): Promise<string>; remove(key: string): Promise<void>; /** Sends a file and answers range requests, which audio and video players need. */
  serve(key: string, type: string, req: Request, res: Response): Promise<void> }
const local: Driver = {
  /** Returns a path, not a full address, so phones and emulators can each reach the server their own way. */
  async put(key, file) { const to = resolve(storageRoot, key); if (!to.startsWith(storageRoot + sep)) throw new Error('bad key'); await mkdir(dirname(to), { recursive: true }); await copyFile(file, to); return `/media/${key}`; },
  async remove(key) { await rm(resolve(storageRoot, key), { force: true }); },
  serve: (key, type, _req, res) => new Promise((ok, no) => { res.type(type); res.sendFile(key, { root: storageRoot, cacheControl: false, dotfiles: 'deny' }, (e) => (e && !res.headersSent ? no(e) : ok())); }),
};
function s3(): Driver {
  const client = new S3Client({
    region: env.S3_REGION!, ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
    ...(env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY ? { credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } } : {}),
  });
  return {
    async put(key, file, type) { await client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: await readFile(file), ContentType: type, CacheControl: 'public, max-age=31536000, immutable' })); return `${env.S3_PUBLIC_URL!.replace(/\/$/, '')}/${key}`; },
    async remove(key) { await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key })); },
    async serve(key, type, req, res) {
      const r = await client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ...(req.headers.range ? { Range: req.headers.range } : {}) }));
      res.status(r.ContentRange ? 206 : 200).set({ 'Content-Type': type, 'Accept-Ranges': 'bytes', ...(r.ContentRange ? { 'Content-Range': r.ContentRange } : {}), ...(r.ContentLength ? { 'Content-Length': String(r.ContentLength) } : {}) });
      const body = r.Body as Readable; body.on('error', () => res.destroy()); body.pipe(res);
    },
  };
}
export const storage = env.STORAGE_DRIVER === 's3' ? s3() : local;
