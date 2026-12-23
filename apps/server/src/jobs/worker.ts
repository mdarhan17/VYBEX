import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { queueConnection } from '../config/redis.js';
import { Media, PushToken, User } from '../models/index.js';
import { deleteMedia, failVideo, processVideo } from '../services/media.js';
import { refreshTrends } from '../services/trends.js';
import { closeBattles } from '../services/battles.js';
import { purgeAccount } from '../services/users.js';
import { PREFIX, queues, type PushJob } from './queues.js';

async function sendPush(j: PushJob) {
  const tokens = (await PushToken.find({ userId: j.userId }).lean()).map((t) => t.token);
  if (!tokens.length) return;
  const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', ...(env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}) }, body: JSON.stringify(tokens.map((to) => ({ to, title: j.title, body: j.body, data: j.data, sound: 'default' }))) });
  if (!res.ok) throw new Error(`Expo push replied ${res.status}`);
  const { data } = (await res.json()) as { data: { status: string; details?: { error?: string } }[] };
  const dead = tokens.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered');
  if (dead.length) await PushToken.deleteMany({ token: { $in: dead } });
}
export async function dailyCleanup() {
  for (const u of await User.find({ status: 'deleting', deleteAfter: { $lt: new Date() } }, '_id').lean()) await purgeAccount(String(u._id));
  // Files that were uploaded but never posted, or whose post was removed.
  const old = await Media.find({ inUse: false, updatedAt: { $lt: new Date(Date.now() - 864e5) } }, '_id').limit(500).lean();
  await deleteMedia(old.map((m) => m._id));
}
/** Deletes files of expired stories and opened snaps, and ends battles whose time is up. */
export async function quickCleanup() { await deleteMedia((await Media.find({ expiresAt: { $lt: new Date() } }, '_id').limit(500).lean()).map((m) => m._id)); await closeBattles(); }
export async function startWorkers() {
  const connection = queueConnection();
  const video = new Worker('video', async (job) => processVideo(job.data.mediaId), { connection, prefix: PREFIX, concurrency: 1, lockDuration: 120_000 });
  video.on('failed', (job, err) => { if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) void failVideo(job.data.mediaId, err.message).catch((e) => logger.error({ err: e }, 'could not mark video as failed')); });
  const push = new Worker<PushJob>('push', async (job) => sendPush(job.data), { connection: queueConnection(), prefix: PREFIX, concurrency: 5 });
  const cron = new Worker('cron', async (job) => { if (job.name === 'trends') await refreshTrends(); else if (job.name === 'quick') await quickCleanup(); else await dailyCleanup(); }, { connection: queueConnection(), prefix: PREFIX });
  for (const w of [video, push, cron]) w.on('error', (e) => logger.warn({ err: e.message }, 'worker error'));
  await queues().cron.upsertJobScheduler('trends', { every: 5 * 60_000 }, { name: 'trends' });
  await queues().cron.upsertJobScheduler('quick', { every: 60_000 }, { name: 'quick' });
  await queues().cron.upsertJobScheduler('daily', { every: 864e5 }, { name: 'daily' });
  logger.info('background workers started');
  return async () => { await Promise.all([video.close(), push.close(), cron.close()]); };
}
