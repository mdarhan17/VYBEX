import { z } from 'zod';
import { ageOn, INTERESTS, LANGUAGE_CODES, LIMITS, MEME_CATEGORIES, REPORT_REASONS, VISIBILITIES, VYBE_MODES, COUNTRIES, type VybeMode } from '@vybex/shared';

export { z };
export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');
export const username = z.string().trim().toLowerCase().min(3, 'Use at least 3 characters').max(24, 'Use at most 24 characters')
  .regex(/^[a-z0-9_](?:[a-z0-9_.]*[a-z0-9_])$/, 'Use letters, numbers, dots and underscores');
export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));
export const password = z.string().min(10, 'Use at least 10 characters').max(128)
  .refine((p) => /[a-z]/i.test(p) && /\d/.test(p), 'Include at least one letter and one number');
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((s) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(+d) && d.toISOString().startsWith(s); }, 'That date does not exist');
export const dateOfBirth = isoDate.refine((s) => { const a = ageOn(new Date(`${s}T00:00:00Z`)); return a >= LIMITS.minAge && a < 120; }, `You must be at least ${LIMITS.minAge} to join`);
export const otp = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
const displayName = z.string().trim().min(1, 'Enter your name').max(LIMITS.displayName);
const country = z.enum(COUNTRIES.map((c) => c.code) as [string, ...string[]]);

export const registerBody = z.object({ email, password, username, displayName, dateOfBirth });
export const loginBody = z.object({ identifier: z.string().trim().toLowerCase().min(3, 'Enter your email or username').max(254), password: z.string().min(1, 'Enter your password').max(128), deviceName: z.string().max(80).optional(), otp: z.string().trim().max(20).optional() });
export const refreshBody = z.object({ refreshToken: z.string().min(20).max(200) });
export const verifyEmailBody = z.object({ code: otp });
export const forgotBody = z.object({ email });
export const resetBody = z.object({ email, code: otp, password });
export const socialBody = z.object({ idToken: z.string().min(20).max(8000), username: username.optional(), dateOfBirth: dateOfBirth.optional(), otp: z.string().trim().max(20).optional() });

export const updateMeBody = z.object({
  displayName, bio: z.string().trim().max(LIMITS.bio), links: z.array(z.url({ protocol: /^https?$/ })).max(3),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length), language: z.enum(LANGUAGE_CODES), country: country.nullable(),
  isPrivate: z.boolean(), avatarMediaId: objectId.nullable(), coverMediaId: objectId.nullable(), onboarded: z.literal(true),
  privacy: z.object({ messages: z.enum(['everyone', 'following', 'none']), showActivity: z.boolean(), personalization: z.boolean(), pushEnabled: z.boolean() }).partial(),
}).partial();

export const pageQuery = z.object({ cursor: z.string().max(200).optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });
export const feedQuery = pageQuery.extend({
  tab: z.enum(['for-you', 'following', 'trending', 'videos', 'discussions']).default('for-you'),
  mode: z.enum(Object.keys(VYBE_MODES) as [VybeMode, ...VybeMode[]]).default('all'),
});
export const memeQuery = pageQuery.extend({ sort: z.enum(['hot', 'fresh', 'for-you']).default('hot'), category: z.enum(MEME_CATEGORIES).optional(), country: country.optional() });

export const createPostBody = z.object({
  kind: z.enum(['text', 'image', 'video', 'short', 'meme', 'poll']),
  text: z.string().trim().max(LIMITS.postText).default(''),
  mediaIds: z.array(objectId).max(LIMITS.carousel).default([]),
  topics: z.array(z.enum(INTERESTS)).max(3).default([]),
  memeCategory: z.enum(MEME_CATEGORIES).optional(), visibility: z.enum(VISIBILITIES).default('public'),
  aiAssisted: z.boolean().default(false), altText: z.string().trim().max(300).optional(), quoteOf: objectId.optional(), title: z.string().trim().max(LIMITS.title).optional(),
  thread: z.array(z.string().trim().min(1).max(LIMITS.postText)).max(LIMITS.threadParts - 1).default([]), communityId: objectId.optional(), remixOf: objectId.optional(), allowRemix: z.boolean().default(true),
  poll: z.object({ options: z.array(z.string().trim().min(1).max(60)).min(2).max(4), hours: z.number().int().min(1).max(168).default(24) }).optional(),
}).superRefine((b, ctx) => {
  const bad = (message: string, path: string) => ctx.addIssue({ code: 'custom', message, path: [path] });
  if (b.kind === 'text' && !b.text && !b.quoteOf) bad('Write something first', 'text');
  if (b.kind === 'text' && b.mediaIds.length) bad('Text posts cannot contain media', 'mediaIds');
  if (b.kind === 'image' && !b.mediaIds.length) bad('Add at least one image', 'mediaIds');
  if (['video', 'short', 'meme'].includes(b.kind) && b.mediaIds.length !== 1) bad('Add exactly one file', 'mediaIds');
  if (b.kind === 'poll' && (!b.poll || !b.text)) bad('A poll needs a question and at least two options', 'poll');
  if (b.kind !== 'poll' && b.poll) bad('Only polls can have options', 'poll');
  if (b.thread.length && b.kind !== 'text') bad('Only text posts can be threads', 'thread');
  if (b.remixOf && b.kind !== 'meme') bad('Only memes can be remixes', 'remixOf');
  if (new Set(b.poll?.options.map((o) => o.toLowerCase())).size !== (b.poll?.options.length ?? 0)) bad('Poll options must be different', 'poll');
});
export const editPostBody = z.object({ text: z.string().trim().max(LIMITS.postText) });
export const commentBody = z.object({ text: z.string().trim().min(1, 'Write a comment first').max(LIMITS.commentText), parentId: objectId.optional() });
export const voteBody = z.object({ optionId: objectId });
export const reportBody = z.object({ targetType: z.enum(['user', 'post', 'comment', 'message']), targetId: objectId, reason: z.enum(REPORT_REASONS), details: z.string().trim().max(500).default('') });

export const createConversationBody = z.object({ memberIds: z.array(objectId).min(1).max(49), title: z.string().trim().min(1).max(60).optional() });
export const sendMessageBody = z.object({
  clientId: z.string().min(8).max(64), text: z.string().trim().max(LIMITS.messageText).default(''),
  replyToId: objectId.optional(), sharedPostId: objectId.optional(), mediaId: objectId.optional(), snap: z.boolean().default(false),
}).refine((b) => b.text || b.sharedPostId || b.mediaId, 'Write a message first');
export const editMessageBody = z.object({ text: z.string().trim().min(1).max(LIMITS.messageText) });
export const readBody = z.object({ seq: z.number().int().min(0) });
export const memberSettingsBody = z.object({ muted: z.boolean(), archived: z.boolean() }).partial();

const lang = z.enum(LANGUAGE_CODES).default('en');
export const aiCaptionBody = z.object({ topic: z.string().trim().min(2, 'Describe the joke first').max(300), templateName: z.string().max(80).optional(), language: lang });
export const aiPostBody = z.object({ task: z.enum(['caption', 'hashtags', 'ideas']), input: z.string().trim().min(2).max(1000), language: lang });
export const aiRewriteBody = z.object({ text: z.string().trim().min(1).max(2000), action: z.enum(['grammar', 'friendly', 'professional', 'shorter', 'translate']), language: lang, consent: z.literal(true, 'Confirm that this text can be sent to the AI provider') });
export const aiChatBody = z.object({ conversationId: objectId.optional(), text: z.string().trim().min(1).max(2000) });

export const storyBody = z.object({ mediaId: objectId, caption: z.string().trim().max(200).default(''), audience: z.enum(['followers', 'close']).default('followers') });
export const communityBody = z.object({ name: z.string().trim().min(3, 'Use at least 3 characters').max(40), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letters, numbers and dashes').min(3).max(30), description: z.string().trim().max(300).default(''), rules: z.array(z.string().trim().min(1).max(200)).max(10).default([]), isPrivate: z.boolean().default(false) });
export const battleBody = z.object({ opponent: username, postId: objectId, theme: z.string().trim().min(2, 'Give the battle a theme').max(60), hours: z.number().int().min(1).max(72).default(24) });
export type RegisterInput = z.input<typeof registerBody>;
export type LoginInput = z.input<typeof loginBody>;
export type CreatePostInput = z.input<typeof createPostBody>;
export type UpdateMeInput = z.input<typeof updateMeBody>;
