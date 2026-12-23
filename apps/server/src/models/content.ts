import { model, Schema, Types } from 'mongoose';
import { INTERESTS, LIMITS, MEME_CATEGORIES, POST_KINDS, VISIBILITIES } from '@vybex/shared';
const DAY = 86400;
const ref = (name: string, required = true) => ({ type: Types.ObjectId, ref: name, required });

const mediaSchema = new Schema({
  ownerId: ref('User'), type: { type: String, enum: ['image', 'video', 'audio'], required: true },
  status: { type: String, enum: ['processing', 'ready', 'failed'], default: 'ready' },
  url: { type: String, default: null }, thumbUrl: { type: String, default: null }, keys: { type: [String], default: [] },
  tempPath: { type: String, default: null }, width: { type: Number, default: 0 }, height: { type: Number, default: 0 },
  durationMs: { type: Number, default: null }, bytes: { type: Number, default: 0 }, inUse: { type: Boolean, default: false },
  /** Chat photos. Reached only through signed links that expire. */
  isPrivate: { type: Boolean, default: false },
  /** After this moment the server refuses the file, even with a valid link. The cleanup job then deletes it. */
  expiresAt: { type: Date, default: null },
}, { timestamps: true });
mediaSchema.index({ ownerId: 1, _id: -1 });
mediaSchema.index({ expiresAt: 1 });
mediaSchema.index({ inUse: 1, createdAt: 1 });
export const Media = model('Media', mediaSchema);

/**
 * One collection for every post type. Reposts are small documents that point to the original (`repostOf`).
 * `audience` is the effective visibility (private accounts force `followers`); `hidden` hides suspended or leaving authors.
 */
const postSchema = new Schema({
  authorId: ref('Profile'), kind: { type: String, enum: [...POST_KINDS, 'repost'], required: true },
  text: { type: String, default: '', maxlength: LIMITS.postText },
  mediaIds: { type: [{ type: Types.ObjectId, ref: 'Media' }], default: [], validate: (v: unknown[]) => v.length <= LIMITS.carousel },
  altText: { type: String, default: null }, topics: { type: [{ type: String, enum: INTERESTS }], default: [] },
  memeCategory: { type: String, enum: [...MEME_CATEGORIES, null], default: null },
  hashtags: { type: [String], default: [] }, country: { type: String, default: null },
  visibility: { type: String, enum: VISIBILITIES, default: 'public' }, audience: { type: String, enum: [...VISIBILITIES, 'community'], default: 'public' },
  status: { type: String, enum: ['active', 'processing', 'failed', 'removed'], default: 'active' }, hidden: { type: Boolean, default: false },
  aiAssisted: { type: Boolean, default: false }, quoteOf: ref('Post', false), title: { type: String, default: null }, thread: { type: [String], default: [] }, communityId: ref('Community', false),
  remixOf: ref('Post', false), remixRoot: ref('Post', false), allowRemix: { type: Boolean, default: true }, remixes: { type: Number, default: 0 },
  repostOf: ref('Post', false),
  poll: { type: new Schema({ options: [new Schema({ text: String, votes: { type: Number, default: 0 } })], endsAt: Date }, { _id: false }), default: null },
  counts: {
    likes: { type: Number, default: 0 }, comments: { type: Number, default: 0 }, reposts: { type: Number, default: 0 },
    bookmarks: { type: Number, default: 0 }, views: { type: Number, default: 0 },
  },
  editedAt: { type: Date, default: null }, isDemo: { type: Boolean, default: false },
}, { timestamps: true });
postSchema.index({ authorId: 1, _id: -1 });
postSchema.index({ status: 1, hidden: 1, audience: 1, kind: 1, _id: -1 });
postSchema.index({ hashtags: 1, _id: -1 });
postSchema.index({ mediaIds: 1 });
postSchema.index({ communityId: 1, _id: -1 }, { sparse: true });
postSchema.index({ remixRoot: 1, _id: 1 }, { sparse: true });
postSchema.index({ quoteOf: 1 }, { sparse: true });
postSchema.index({ authorId: 1, repostOf: 1 }, { unique: true, partialFilterExpression: { repostOf: { $type: 'objectId' } } });
postSchema.index({ repostOf: 1 }, { sparse: true });
postSchema.index({ text: 'text', hashtags: 'text' }, { default_language: 'none', language_override: 'textLang' });
export const Post = model('Post', postSchema);

const commentSchema = new Schema({
  postId: ref('Post'), authorId: ref('Profile'), parentId: ref('Comment', false),
  text: { type: String, required: true, maxlength: LIMITS.commentText }, likes: { type: Number, default: 0 }, replyCount: { type: Number, default: 0 },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });
commentSchema.index({ postId: 1, parentId: 1, _id: -1 });
commentSchema.index({ authorId: 1, _id: -1 });
export const Comment = model('Comment', commentSchema);

const reactionSchema = new Schema({ userId: ref('Profile'), targetType: { type: String, enum: ['post', 'comment'], required: true }, targetId: { type: Types.ObjectId, required: true } }, { timestamps: true });
reactionSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
reactionSchema.index({ targetId: 1 });
export const Reaction = model('Reaction', reactionSchema);

const mark = () => new Schema({ userId: ref('Profile'), postId: ref('Post') }, { timestamps: true });
const bookmarkSchema = mark();
bookmarkSchema.index({ userId: 1, postId: 1 }, { unique: true }); bookmarkSchema.index({ userId: 1, _id: -1 });
export const Bookmark = model('Bookmark', bookmarkSchema);
const hiddenSchema = mark();
hiddenSchema.index({ userId: 1, postId: 1 }, { unique: true });
hiddenSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * DAY });
export const HiddenPost = model('HiddenPost', hiddenSchema);

const voteSchema = new Schema({ userId: ref('Profile'), postId: ref('Post'), optionId: { type: Types.ObjectId, required: true } }, { timestamps: true });
voteSchema.index({ userId: 1, postId: 1 }, { unique: true });
export const PollVote = model('PollVote', voteSchema);

/** One row per person, post and action, so repeating an action cannot inflate a trend. Expires after 8 days. */
const engagementSchema = new Schema({
  userId: ref('Profile'), postId: ref('Post'), type: { type: String, enum: ['post', 'view', 'like', 'comment', 'repost', 'share'], required: true },
  weight: { type: Number, required: true }, tags: { type: [String], default: [] }, topics: { type: [String], default: [] },
  country: { type: String, default: null }, isDemo: { type: Boolean, default: false },
}, { timestamps: true });
engagementSchema.index({ userId: 1, postId: 1, type: 1 }, { unique: true });
engagementSchema.index({ createdAt: 1 }, { expireAfterSeconds: 8 * DAY });
engagementSchema.index({ postId: 1 });
export const Engagement = model('Engagement', engagementSchema);

const hashtagSchema = new Schema({ tag: { type: String, required: true, unique: true }, posts: { type: Number, default: 0 }, blocked: { type: Boolean, default: false } }, { timestamps: true });
export const Hashtag = model('Hashtag', hashtagSchema);
const trendSchema = new Schema({
  scope: { type: String, required: true }, tag: { type: String, required: true }, rank: { type: Number, required: true }, score: { type: Number, required: true },
  posts: Number, people: Number, isDemo: { type: Boolean, default: false }, run: { type: String, required: true },
}, { timestamps: true });
trendSchema.index({ scope: 1, run: 1, rank: 1 });
trendSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * DAY });
export const TrendingTopic = model('TrendingTopic', trendSchema);

const templateSchema = new Schema({
  slug: { type: String, required: true, unique: true }, name: { type: String, required: true }, imageUrl: { type: String, required: true },
  width: { type: Number, required: true }, height: { type: Number, required: true }, tags: { type: [String], default: [] },
  boxes: { type: [new Schema({ x: Number, y: Number, w: Number, text: String }, { _id: false })], default: [] },
}, { timestamps: true });
export const MemeTemplate = model('MemeTemplate', templateSchema);
