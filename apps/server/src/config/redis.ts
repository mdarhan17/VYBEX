import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';
const open = new Set<Redis>();
const make = (extra = {}) => {
  const r = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, ...extra });
  r.on('error', (err: Error) => logger.warn({ err: err.message }, 'redis error'));
  open.add(r);
  return r;
};
export const redis = make();
/** BullMQ blocks on its connections, so it needs its own without a retry cap. */
export const queueConnection = () => make({ maxRetriesPerRequest: null });
export const pubsub = () => make();
/** Closes every connection opened here. BullMQ does not close connections that were passed to it. */
export const closeRedis = () => { for (const r of open) r.disconnect(); open.clear(); };
