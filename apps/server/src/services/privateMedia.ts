import { createHmac } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { Media } from '../models/index.js';
import { safeEqual } from '../utils/crypto.js';
import { forbidden, notFound } from '../utils/errors.js';
import { storage } from './storage.js';
const DAY = 86400;
const sign = (id: string, size: string, exp: number) => createHmac('sha256', env.CODE_SECRET).update(`media:${id}:${size}:${exp}`).digest('base64url');
/** The link is only given to people who may see the photo, and works for one to two days. It stays the same within a day, so phones can cache it. */
export function privateUrl(id: string, size: 'full' | 'thumb', seconds?: number) {
  const exp = seconds ? Math.floor(Date.now() / 1000) + seconds : (Math.floor(Date.now() / 1000 / DAY) + 2) * DAY;
  return `/api/chat-media/${id}/${size}?e=${exp}&s=${sign(id, size, exp)}`;
}
export const servePrivate: RequestHandler = async (req, res, next) => {
  try {
    const id = String(req.params.id), size = String(req.params.size), exp = Number(req.query.e), sig = String(req.query.s ?? '');
    if (!/^[0-9a-f]{24}$/.test(id) || !['full', 'thumb'].includes(size) || !(exp > Date.now() / 1000) || !safeEqual(sig, sign(id, size, exp))) throw forbidden('This link has expired');
    const m = await Media.findOne({ _id: id, isPrivate: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }, 'keys').lean(), key = m?.keys[size === 'full' ? 0 : 1];
    if (!key) throw notFound('This file is gone');
    res.set({ 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "default-src 'none'" });
    await storage.serve(key, key.endsWith('.mp4') ? 'video/mp4' : key.endsWith('.m4a') ? 'audio/mp4' : 'image/webp', req, res).catch(() => { throw notFound('This file is gone'); });
  } catch (e) { next(e); }
};
