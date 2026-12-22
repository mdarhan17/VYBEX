import { randomBytes } from 'node:crypto';
import { COUNTRIES, type Trend } from '@vybex/shared';
import { Engagement, Hashtag, TrendingTopic } from '../models/index.js';
import { redis } from '../config/redis.js';

const HALF_LIFE_H = 8, WINDOW_H = 48, PER_PERSON_CAP = 6, MIN_PEOPLE = 2;
export interface TagUser { tag: string; userId: string; score: number; isDemo: boolean; posts: number }
/**
 * score = (each person's decayed activity, capped) x log2(1 + people).
 * The cap and the minimum number of people stop one busy account from creating a trend.
 */
export function scoreTags(rows: TagUser[]) {
  const by = new Map<string, { sum: number; people: number; real: number; posts: number }>();
  for (const r of rows) {
    const t = by.get(r.tag) ?? { sum: 0, people: 0, real: 0, posts: 0 };
    t.sum += Math.min(PER_PERSON_CAP, r.score); t.people++; if (!r.isDemo) t.real++; t.posts += r.posts; by.set(r.tag, t);
  }
  return [...by].filter(([, t]) => t.people >= MIN_PEOPLE)
    // A tag counts as real only when enough non-demo people take part in it.
    .map(([tag, t]) => ({ tag, score: t.sum * Math.log2(1 + t.people), people: t.people, posts: t.posts, isDemo: t.real < MIN_PEOPLE }))
    .sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag));
}
async function compute(country: string | null) {
  const now = new Date();
  const rows = await Engagement.aggregate<TagUser>([
    { $match: { createdAt: { $gt: new Date(+now - WINDOW_H * 36e5) }, 'tags.0': { $exists: true }, ...(country ? { country } : {}) } },
    { $unwind: '$tags' },
    { $group: { _id: { tag: '$tags', user: '$userId' }, isDemo: { $first: '$isDemo' }, posts: { $sum: { $cond: [{ $eq: ['$type', 'post'] }, 1, 0] } },
      score: { $sum: { $multiply: ['$weight', { $pow: [0.5, { $divide: [{ $max: [0, { $subtract: [now, '$createdAt'] }] }, HALF_LIFE_H * 36e5] }] }] } } } },
    { $project: { _id: 0, tag: '$_id.tag', userId: { $toString: '$_id.user' }, isDemo: 1, posts: 1, score: 1 } },
  ]).allowDiskUse(true);
  const blocked = new Set((await Hashtag.find({ blocked: true }, 'tag').lean()).map((b) => b.tag));
  return scoreTags(rows.filter((r) => !blocked.has(r.tag))).slice(0, 30);
}
export async function refreshTrends() {
  const run = randomBytes(6).toString('hex');
  for (const scope of ['world', ...COUNTRIES.map((c) => c.code)]) {
    const rows = await compute(scope === 'world' ? null : scope);
    if (rows.length) await TrendingTopic.insertMany(rows.map((r, i) => ({ ...r, scope, run, rank: i + 1 })));
  }
  // Readers switch to the new run in one step.
  await redis.set('trends:run', run);
  await TrendingTopic.deleteMany({ run: { $ne: run }, createdAt: { $lt: new Date(Date.now() - 36e5) } });
  return run;
}
export async function getTrends(scope: string): Promise<{ items: Trend[]; updated: boolean }> {
  const run = await redis.get('trends:run');
  if (!run) return { items: [], updated: false };
  const rows = await TrendingTopic.find({ scope, run }).sort({ rank: 1 }).limit(30).lean();
  return { items: rows.map((r) => ({ tag: r.tag, score: Math.round(r.score * 10) / 10, posts: r.posts ?? 0, people: r.people ?? 0, rank: r.rank, isDemo: r.isDemo })), updated: true };
}
