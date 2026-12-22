import { describe, expect, it } from 'vitest';
import { ageOn, extractHashtags, extractMentions } from '@vybex/shared';
import { createPostBody, dateOfBirth, password, username } from '@vybex/validation';
import { diversify } from '../src/services/feed.js';
import { parseJson } from '../src/services/ai/index.js';
import { scoreTags } from '../src/services/trends.js';
import { hashPassword, verifyPassword } from '../src/utils/crypto.js';
import { z } from 'zod';
describe('text parsing', () => {
  it('finds hashtags in any script and ignores numbers and links', () => { expect(extractHashtags('Hi #Memes #മലയാളം #हिन्दी #2024 a&#39; x#no #memes')).toEqual(['memes', 'മലയാളം', 'हिन्दी']); });
  it('finds mentions but not email addresses', () => { expect(extractMentions('hey @Meera. and me@site.com @arjun_1')).toEqual(['meera', 'arjun_1']); });
  it('counts age by birthday', () => { const d = new Date('2010-06-15T00:00:00Z'); expect(ageOn(d, new Date('2026-06-14T12:00:00Z'))).toBe(15); expect(ageOn(d, new Date('2026-06-15T00:00:00Z'))).toBe(16); });
});
describe('validation', () => {
  it('checks usernames, passwords and dates', () => {
    expect(username.parse(' Meera_1 ')).toBe('meera_1');
    for (const bad of ['ab', '.abc', 'abc.', 'a b c', 'x'.repeat(25)]) expect(username.safeParse(bad).success).toBe(false);
    expect(password.safeParse('short1').success).toBe(false); expect(password.safeParse('longenough1').success).toBe(true);
    expect(dateOfBirth.safeParse('2001-02-30').success).toBe(false); expect(dateOfBirth.safeParse(`${new Date().getFullYear() - 10}-01-01`).success).toBe(false);
  });
  it('rejects posts that do not fit their type', () => {
    expect(createPostBody.safeParse({ kind: 'text', text: ' ' }).success).toBe(false); expect(createPostBody.safeParse({ kind: 'meme' }).success).toBe(false);
    expect(createPostBody.safeParse({ kind: 'poll', text: 'q', poll: { options: ['Yes', 'yes'] } }).success).toBe(false); expect(createPostBody.safeParse({ kind: 'poll', text: 'q', poll: { options: ['Yes', 'No'] } }).success).toBe(true);
  });
});
describe('ranking', () => {
  it('spreads out posts by one author', () => { expect(diversify([{ id: 'a1', author: 'a', score: 10 }, { id: 'a2', author: 'a', score: 9.9 }, { id: 'b1', author: 'b', score: 8 }])).toEqual(['a1', 'b1', 'a2']); });
  it('does not let one busy account make a trend', () => {
    const row = (tag: string, userId: string, score: number, isDemo = false) => ({ tag, userId, score, isDemo, posts: 1 });
    const r = scoreTags([row('spam', 'x', 9999), row('real', 'a', 3), row('real', 'b', 3), row('real', 'c', 3), row('pushed', 'x', 9999), row('pushed', 'y', 1), row('demo', 'd', 5, true), row('demo', 'e', 5, true)]);
    expect(r.map((t) => t.tag)).toEqual(['real', 'demo', 'pushed']); expect(r.find((t) => t.tag === 'demo')!.isDemo).toBe(true); expect(r.find((t) => t.tag === 'real')!.isDemo).toBe(false);
  });
});
describe('AI replies', () => { it('reads JSON inside extra text and rejects bad shapes', () => { const s = z.array(z.string()); expect(parseJson('Sure!\n```json\n["a","b"]\n```', s)).toEqual(['a', 'b']); expect(() => parseJson('no idea', s)).toThrow(); expect(() => parseJson('[1]', s)).toThrow(); }); });
describe('passwords', () => { it('verifies hashes and handles missing accounts', async () => { const h = await hashPassword('correct-horse-1'); expect(h).toContain('$argon2id$'); expect(await verifyPassword(h, 'correct-horse-1')).toBe(true); expect(await verifyPassword(h, 'nope')).toBe(false); expect(await verifyPassword(null, 'no-such-account-0')).toBe(false); }); });
