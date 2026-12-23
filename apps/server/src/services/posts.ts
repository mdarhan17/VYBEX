import type { z } from 'zod';
import type { Types } from 'mongoose';
import { extractHashtags, extractMentions, LIMITS } from '@vybex/shared';
import type { createPostBody } from '@vybex/validation';
import { Bookmark, Comment, Community, Playlist, PlaylistItem, WatchHistory, Engagement, Hashtag, HiddenPost, Media, PollVote, Post, Profile, Reaction } from '../models/index.js';
import { isDuplicate } from '../config/db.js';
import { redis } from '../config/redis.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { after, before, paginate } from '../utils/cursor.js';
import { notify } from './notify.js';
import { presentComments, presentPosts, type PostDoc } from './present.js';
import { canSee, loadViewer, type Viewer } from './viewer.js';

const WEIGHT = { post: 3, view: 0.2, like: 1, comment: 2, repost: 3, share: 2 } as const;
export async function record(userId: string, p: { _id: Types.ObjectId; hashtags: string[]; topics: string[]; audience: string }, type: keyof typeof WEIGHT) {
  if (p.audience !== 'public') return;
  const me = await Profile.findById(userId, 'country isDemo').lean();
  try { await Engagement.create({ userId, postId: p._id, type, weight: WEIGHT[type], tags: p.hashtags, topics: p.topics, country: me?.country ?? null, isDemo: me?.isDemo ?? false }); }
  catch (e) { if (!isDuplicate(e)) throw e; }
}
const forget = (userId: string, postId: string, type: keyof typeof WEIGHT) => Engagement.deleteOne({ userId, postId, type });

export async function visiblePost(id: string, v: Viewer): Promise<PostDoc> {
  const p = await Post.findById(id).lean();
  if (!p || p.repostOf || !canSee(p, v)) throw notFound('This post is not available');
  return p;
}
async function mention(text: string, actorId: string, post: PostDoc, once: string, skip: string[] = []) {
  const names = extractMentions(text);
  if (!names.length) return;
  for (const t of await Profile.find({ username: { $in: names }, active: true }, '_id').lean()) {
    const id = String(t._id);
    // Nobody is notified about a post that they cannot open.
    if (!skip.includes(id) && canSee(post, await loadViewer(id))) await notify({ userId: id, actorId, type: 'mention', postId: String(post._id), text, once });
  }
}
async function countTags(tags: string[], by: 1 | -1) {
  if (tags.length) await Hashtag.bulkWrite(tags.map((tag) => ({ updateOne: { filter: { tag }, update: { $inc: { posts: by } }, upsert: by === 1 } })));
}
export async function createPost(userId: string, b: z.output<typeof createPostBody>, v: Viewer) {
  const me = (await Profile.findById(userId).lean())!;
  if (b.text.length > 20 && await Post.exists({ authorId: userId, text: b.text, status: { $ne: 'removed' }, createdAt: { $gt: new Date(Date.now() - 600_000) } })) throw conflict('You just posted this. Change it or wait a few minutes.', 'duplicate_post');
  const media = await Media.find({ _id: { $in: b.mediaIds }, ownerId: userId, isPrivate: { $ne: true } }).lean();
  if (media.length !== new Set(b.mediaIds).size) throw badRequest('One of the files is missing. Upload it again.', 'media_missing');
  const wants = b.kind === 'video' || b.kind === 'short' ? 'video' : 'image';
  if (media.some((m) => m.type !== wants)) throw badRequest(wants === 'video' ? 'Add a video file' : 'Add image files only', 'media_type');
  if (media.some((m) => m.status === 'failed')) throw badRequest('That video could not be processed. Upload another one.', 'media_failed');
  if (b.kind === 'short' && (media[0]!.durationMs ?? 0) > LIMITS.shortSeconds * 1000 + 500) throw badRequest('Shorts can be up to 3 minutes long', 'short_too_long');
  let quoted: PostDoc | null = null;
  if (b.quoteOf) { quoted = await visiblePost(b.quoteOf, v); if (quoted.audience !== 'public' && String(quoted.authorId) !== userId) throw forbidden('This post can only be seen by followers, so it cannot be quoted'); }
  let parent: PostDoc | null = null;
  if (b.remixOf) { parent = await visiblePost(b.remixOf, v); if (parent.kind !== 'meme' || parent.audience !== 'public' || parent.allowRemix === false) throw forbidden('The creator does not allow remixes of this meme', 'remix_not_allowed'); }
  let audience: 'public' | 'followers' | 'community' = me.isPrivate ? 'followers' : b.visibility;
  if (b.communityId) { if (!v.communities.has(b.communityId)) throw forbidden('Join this community before you post in it', 'not_a_member'); const g = (await Community.findById(b.communityId, 'isPrivate').lean())!; audience = g.isPrivate || me.isPrivate ? 'community' : 'public'; }
  const hashtags = extractHashtags([b.text, ...b.thread].join(' '));
  const topics = b.kind === 'meme' ? [...new Set(['memes' as const, ...b.topics])].slice(0, 3) : b.topics;
  const doc = await Post.create({
    authorId: userId, kind: b.kind, text: b.text, mediaIds: b.mediaIds, topics, hashtags, country: me.country, altText: b.altText ?? null, aiAssisted: b.aiAssisted,
    memeCategory: b.kind === 'meme' ? b.memeCategory ?? 'everyday' : null, visibility: b.visibility, audience, thread: b.thread, title: b.kind === 'video' ? b.title || null : null, allowRemix: b.allowRemix, ...(b.communityId ? { communityId: b.communityId } : {}), ...(parent ? { remixOf: parent._id, remixRoot: parent.remixRoot ?? parent._id } : {}),
    status: media.some((m) => m.status === 'processing') ? 'processing' : 'active', ...(b.quoteOf ? { quoteOf: b.quoteOf } : {}), isDemo: me.isDemo,
    poll: b.poll ? { options: b.poll.options.map((text) => ({ text })), endsAt: new Date(Date.now() + b.poll.hours * 36e5) } : null,
  });
  const id = String(doc._id);
  // The video job may finish while the post is being saved, so check again.
  if (doc.status === 'processing' && !(await Media.exists({ _id: { $in: b.mediaIds }, status: { $ne: 'ready' } }))) await Post.updateOne({ _id: id, status: 'processing' }, { status: 'active' });
  await Promise.all([Media.updateMany({ _id: { $in: b.mediaIds } }, { inUse: true }), Profile.updateOne({ _id: userId }, { $inc: { 'counts.posts': 1 } }), countTags(hashtags, 1)]);
  const p = (await Post.findById(id).lean())!;
  await record(userId, p, 'post');
  if (b.communityId) await Community.updateOne({ _id: b.communityId }, { $inc: { posts: 1 } });
  if (parent) { await Post.updateOne({ _id: parent._id }, { $inc: { remixes: 1 } }); await notify({ userId: String(parent.authorId), actorId: userId, type: 'remix', postId: id, text: b.text, once: id }); }
  if (quoted) await notify({ userId: String(quoted.authorId), actorId: userId, type: 'quote', postId: id, text: b.text, once: id });
  await mention(b.text, userId, p, id);
  return (await presentPosts([p], v))[0]!;
}
export async function editPost(id: string, v: Viewer, text: string) {
  const p = await visiblePost(id, v);
  if (String(p.authorId) !== v.id) throw forbidden('Only the author can edit a post');
  if (!text && (p.kind === 'poll' || (p.kind === 'text' && !p.quoteOf))) throw badRequest('Write something first');
  const tags = extractHashtags([text, ...p.thread].join(' '));
  await Promise.all([countTags(p.hashtags.filter((t) => !tags.includes(t)), -1), countTags(tags.filter((t) => !p.hashtags.includes(t)), 1), Engagement.updateMany({ postId: id }, { tags })]);
  const n = (await Post.findByIdAndUpdate(id, { text, hashtags: tags, editedAt: new Date() }, { returnDocument: 'after' }).lean())!;
  await mention(text, v.id!, n, id);
  return (await presentPosts([n], v))[0]!;
}
/** Also used by moderators. Media files are cleaned up later by the daily job. */
export async function removePost(id: string) {
  const p = await Post.findOneAndUpdate({ _id: id, status: { $ne: 'removed' } }, { status: 'removed' }).lean();
  if (!p) return;
  if (p.repostOf) return;
  await Promise.all([
    Profile.updateOne({ _id: p.authorId }, { $inc: { 'counts.posts': -1 } }), countTags(p.hashtags, -1), Media.updateMany({ _id: { $in: p.mediaIds } }, { inUse: false }),
    Post.deleteMany({ repostOf: id }), Engagement.deleteMany({ postId: id }), Bookmark.deleteMany({ postId: id }), PlaylistItem.find({ postId: id }).lean().then((r) => Promise.all(r.map((x) => Playlist.updateOne({ _id: x.playlistId }, { $inc: { items: -1 } })))).then(() => PlaylistItem.deleteMany({ postId: id })),
    p.communityId ? Community.updateOne({ _id: p.communityId }, { $inc: { posts: -1 } }) : null, p.remixOf ? Post.updateOne({ _id: p.remixOf }, { $inc: { remixes: -1 } }) : null, WatchHistory.deleteMany({ postId: id }),
  ]);
}
export async function deletePost(id: string, v: Viewer) {
  const p = await Post.findById(id).lean();
  if (!p || p.status === 'removed') throw notFound('This post is not available');
  if (String(p.authorId) !== v.id) throw forbidden('Only the author can delete a post');
  await removePost(id);
}
/** The whole family of a meme, oldest first. */
export async function memeChain(id: string, v: Viewer) {
  const p = await visiblePost(id, v), root = p.remixRoot ?? p._id;
  const rows = await Post.find({ $or: [{ _id: root }, { remixRoot: root }], status: 'active' }).sort({ _id: 1 }).limit(200).lean(), shown = await presentPosts(rows, v), ids = new Set(shown.map((x) => x.id)), up = new Map(rows.map((r) => [String(r._id), r.remixOf ? String(r.remixOf) : null]));
  return { items: shown.map((post) => { const q = up.get(post.id) ?? null; return { post, parentId: q && ids.has(q) ? q : null }; }) };
}
export async function likePost(id: string, v: Viewer, on: boolean) {
  const p = await visiblePost(id, v), me = v.id!;
  if (on) {
    try { await Reaction.create({ userId: me, targetType: 'post', targetId: id }); } catch (e) { if (isDuplicate(e)) return { liked: true }; throw e; }
    await Post.updateOne({ _id: id }, { $inc: { 'counts.likes': 1 } });
    await record(me, p, 'like');
    await notify({ userId: String(p.authorId), actorId: me, type: 'like', postId: id, once: `${id}:${me}` });
  } else {
    const r = await Reaction.deleteOne({ userId: me, targetType: 'post', targetId: id });
    if (r.deletedCount) { await Post.updateOne({ _id: id }, { $inc: { 'counts.likes': -1 } }); await forget(me, id, 'like'); }
  }
  return { liked: on };
}
export async function bookmarkPost(id: string, v: Viewer, on: boolean) {
  if (on) {
    await visiblePost(id, v);
    try { await Bookmark.create({ userId: v.id!, postId: id }); await Post.updateOne({ _id: id }, { $inc: { 'counts.bookmarks': 1 } }); } catch (e) { if (!isDuplicate(e)) throw e; }
  } else if ((await Bookmark.deleteOne({ userId: v.id!, postId: id })).deletedCount) await Post.updateOne({ _id: id }, { $inc: { 'counts.bookmarks': -1 } });
  return { bookmarked: on };
}
export async function repost(id: string, v: Viewer, on: boolean) {
  const me = v.id!;
  if (on) {
    const p = await visiblePost(id, v);
    if (p.audience !== 'public') throw forbidden('This post can only be seen by followers, so it cannot be reposted');
    const prof = (await Profile.findById(me, 'isPrivate isDemo').lean())!;
    try { await Post.create({ authorId: me, kind: 'repost', repostOf: id, audience: prof.isPrivate ? 'followers' : 'public', isDemo: prof.isDemo }); } catch (e) { if (isDuplicate(e)) return { reposted: true }; throw e; }
    await Post.updateOne({ _id: id }, { $inc: { 'counts.reposts': 1 } });
    await record(me, p, 'repost');
    await notify({ userId: String(p.authorId), actorId: me, type: 'repost', postId: id, once: `${id}:${me}` });
  } else if ((await Post.deleteOne({ authorId: me, repostOf: id })).deletedCount) { await Post.updateOne({ _id: id }, { $inc: { 'counts.reposts': -1 } }); await forget(me, id, 'repost'); }
  return { reposted: on };
}
export async function viewPost(id: string, v: Viewer) {
  const p = await visiblePost(id, v);
  if (String(p.authorId) === v.id || !(await redis.set(`view:${id}:${v.id}`, '1', 'EX', 86400, 'NX'))) return;
  await Post.updateOne({ _id: id }, { $inc: { 'counts.views': 1 } });
  await record(v.id!, p, 'view');
}
export async function sharePost(id: string, v: Viewer) { await record(v.id!, await visiblePost(id, v), 'share'); }
export async function hidePost(id: string, v: Viewer) { await visiblePost(id, v); await HiddenPost.updateOne({ userId: v.id!, postId: id }, {}, { upsert: true }); }
export async function votePoll(id: string, v: Viewer, optionId: string) {
  const p = await visiblePost(id, v);
  if (!p.poll) throw badRequest('This post is not a poll');
  if (+p.poll.endsAt! < Date.now()) throw badRequest('This poll has ended', 'poll_closed');
  if (!p.poll.options.some((o) => String(o._id) === optionId)) throw badRequest('Choose one of the options');
  try { await PollVote.create({ userId: v.id!, postId: id, optionId }); } catch (e) { if (isDuplicate(e)) throw conflict('You already voted', 'already_voted'); throw e; }
  await Post.updateOne({ _id: id, 'poll.options._id': optionId }, { $inc: { 'poll.options.$.votes': 1 } });
  return (await presentPosts([(await Post.findById(id).lean())!], v))[0]!;
}

export async function listComments(postId: string, v: Viewer, q: { cursor?: string; limit: number }, parentId: string | null) {
  await visiblePost(postId, v);
  const hide = [...v.blocked, ...v.muted];
  // Threads read newest first, replies oldest first.
  const rows = await Comment.find({ postId, parentId, authorId: { $nin: hide }, ...(parentId ? after(q.cursor) : before(q.cursor)), $or: [{ deletedAt: null }, { replyCount: { $gt: 0 } }] }).sort({ _id: parentId ? 1 : -1 }).limit(q.limit + 1).lean();
  const p = paginate(rows, q.limit);
  return { items: await presentComments(p.rows, v), nextCursor: p.nextCursor };
}
export async function addComment(postId: string, v: Viewer, b: { text: string; parentId?: string }) {
  const p = await visiblePost(postId, v), me = v.id!;
  let root: string | null = null, replied: string | null = null;
  if (b.parentId) {
    const parent = await Comment.findOne({ _id: b.parentId, postId, deletedAt: null }).lean();
    if (!parent || v.blocked.has(String(parent.authorId))) throw notFound('That comment is not available');
    // Replies to replies join the same thread.
    root = String(parent.parentId ?? parent._id); replied = String(parent.authorId);
  }
  const c = await Comment.create({ postId, authorId: me, ...(root ? { parentId: root } : {}), text: b.text });
  await Promise.all([Post.updateOne({ _id: postId }, { $inc: { 'counts.comments': 1 } }), root ? Comment.updateOne({ _id: root }, { $inc: { replyCount: 1 } }) : null]);
  await record(me, p, 'comment');
  if (replied) await notify({ userId: replied, actorId: me, type: 'reply', postId, text: b.text, once: String(c._id) });
  if (String(p.authorId) !== replied) await notify({ userId: String(p.authorId), actorId: me, type: 'comment', postId, text: b.text, once: String(c._id) });
  await mention(b.text, me, p, String(c._id), [String(p.authorId), ...(replied ? [replied] : [])]);
  return (await presentComments([c.toObject()], v))[0]!;
}
export async function removeComment(id: string) {
  const c = await Comment.findOneAndUpdate({ _id: id, deletedAt: null }, { deletedAt: new Date() }).lean();
  if (!c) return;
  await Promise.all([Post.updateOne({ _id: c.postId }, { $inc: { 'counts.comments': -1 } }), c.parentId ? Comment.updateOne({ _id: c.parentId }, { $inc: { replyCount: -1 } }) : null]);
}
export async function deleteComment(id: string, v: Viewer) {
  const c = await Comment.findOne({ _id: id, deletedAt: null }).lean();
  if (!c) throw notFound('That comment is not available');
  const owner = await Post.exists({ _id: c.postId, authorId: v.id! });
  if (String(c.authorId) !== v.id && !owner) throw forbidden('You can only delete your own comments, or comments on your posts');
  await removeComment(id);
}
export async function likeComment(id: string, v: Viewer, on: boolean) {
  const c = await Comment.findOne({ _id: id, deletedAt: null }).lean();
  if (!c) throw notFound('That comment is not available');
  await visiblePost(String(c.postId), v);
  if (on) { try { await Reaction.create({ userId: v.id!, targetType: 'comment', targetId: id }); await Comment.updateOne({ _id: id }, { $inc: { likes: 1 } }); } catch (e) { if (!isDuplicate(e)) throw e; } }
  else if ((await Reaction.deleteOne({ userId: v.id!, targetType: 'comment', targetId: id })).deletedCount) await Comment.updateOne({ _id: id }, { $inc: { likes: -1 } });
  return { liked: on };
}
