import { FeatureFlag } from '../models/index.js';
import { unavailable } from '../utils/errors.js';
export const FLAGS = [
  { key: 'ai', description: 'VYBE AI captions, rewriting and assistant' }, { key: 'registration', description: 'New accounts' },
  { key: 'uploads', description: 'Photo and video uploads' }, { key: 'shorts', description: 'Posting Shorts' }, { key: 'chat', description: 'Sending messages' },
] as const;
export type Flag = (typeof FLAGS)[number]['key'];
export const ensureFlags = () => FeatureFlag.bulkWrite(FLAGS.map((f) => ({ updateOne: { filter: { key: f.key }, update: { $setOnInsert: { enabled: true }, $set: { description: f.description } }, upsert: true } })));
export const allFlags = async (): Promise<Record<string, boolean>> => ({ ...Object.fromEntries(FLAGS.map((f) => [f.key, true])), ...Object.fromEntries((await FeatureFlag.find().lean()).map((f) => [f.key, f.enabled])) });
export async function requireFlag(key: Flag) { if (await FeatureFlag.exists({ key, enabled: false })) throw unavailable(`${FLAGS.find((f) => f.key === key)!.description} are paused right now`, 'feature_off'); }
