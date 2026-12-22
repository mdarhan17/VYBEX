import type { Response } from 'express';
import { redis } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';
/** Fixed-window limiter. If Redis is down it lets requests through and logs, so an outage does not lock everyone out. */
export async function rateLimit(name: string, who: string, max: number, perSec: number, res?: Response) {
  const slot = Math.floor(Date.now() / 1000 / perSec);
  const key = `rl:${name}:${who}:${slot}`;
  let n: number;
  try {
    const r = await redis.multi().incr(key).expire(key, perSec).exec();
    n = Number(r?.[0]?.[1] ?? 0);
  } catch (e) { logger.warn({ err: (e as Error).message }, 'rate limiter unavailable'); return; }
  if (n > max) {
    res?.setHeader('Retry-After', String((slot + 1) * perSec - Math.floor(Date.now() / 1000)));
    throw new AppError(429, 'rate_limited', 'Too many attempts. Wait a moment and try again.');
  }
}
