import { Queue } from 'bullmq';
import { queueConnection } from '../config/redis.js';
import { isTest } from '../config/env.js';
export const PREFIX = isTest ? 'vybex-test' : 'vybex';
const defaults = { removeOnComplete: 200, removeOnFail: 500 };
let q: { video: Queue; push: Queue; cron: Queue } | null = null;
export const queues = () => (q ??= {
  video: new Queue('video', { connection: queueConnection(), prefix: PREFIX, defaultJobOptions: { ...defaults, attempts: 2, backoff: { type: 'exponential', delay: 3000 } } }),
  push: new Queue('push', { connection: queueConnection(), prefix: PREFIX, defaultJobOptions: { ...defaults, attempts: 3, backoff: { type: 'exponential', delay: 2000 } } }),
  cron: new Queue('cron', { connection: queueConnection(), prefix: PREFIX, defaultJobOptions: defaults }),
});
export const enqueueVideo = (mediaId: string) => queues().video.add('process', { mediaId });
export interface PushJob { userId: string; title: string; body: string; data: Record<string, unknown> }
export const enqueuePush = (j: PushJob) => queues().push.add('send', j);
export const closeQueues = async () => { if (q) await Promise.all(Object.values(q).map((x) => x.close())); q = null; };
