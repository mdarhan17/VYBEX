import { Types } from 'mongoose';
import type { AppNotification, Comment as CommentDto, Media as MediaDto, Post as PostDto, UserCard } from '@vybex/shared';
import { Bookmark, Community, Media, PollVote, Post, Profile, Reaction } from '../models/index.js';
import { privateUrl } from './privateMedia.js';
import { canSee, followState, type Viewer } from './viewer.js';

type Id = Types.ObjectId | string;
const GONE: UserCard = { id: '', username: 'unavailable', displayName: 'Unavailable account', avatarUrl: null, isVerified: false, isDemo: false };
export const CARD = 'username displayName avatarUrl isVerified isDemo active';
export const card = (p: { _id: Id; username: string; displayName: string; avatarUrl?: string | null; isVerified: boolean; isDemo: boolean; active?: boolean } | null | undefined): UserCard =>
  !p || p.active === false ? GONE : { id: String(p._id), username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl ?? null, isVerified: p.isVerified, isDemo: p.isDemo };
export async function cards(ids: Id[]): Promise<Map<string, UserCard>> {
  const uniq = [...new Set(ids.map(String))];
  const rows = await Profile.find({ _id: { $in: uniq } }, CARD).lean();
  const m = new Map(rows.map((r) => [String(r._id), card(r)]));
  return new Map(uniq.map((i) => [i, m.get(i) ?? GONE]));
}
export const mediaDto = (m: { _id: Id; type: string; url?: string | null; thumbUrl?: string | null; width: number; height: number; durationMs?: number | null; status: string; isPrivate?: boolean }): MediaDto =>
  ({ id: String(m._id), type: m.type as MediaDto['type'], url: m.isPrivate ? privateUrl(String(m._id), 'full') : m.url ?? null, thumbUrl: m.type === 'audio' ? null : m.isPrivate ? privateUrl(String(m._id), 'thumb') : m.thumbUrl ?? null, width: m.width, height: m.height, durationMs: m.durationMs ?? null, status: m.status as MediaDto['status'] });

type PostDoc = NonNullable<Awaited<ReturnType<typeof findPostLean>>>;
const findPostLean = (id: string) => Post.findById(id).lean();
export type { PostDoc };

/** Turns stored posts into API posts. Reposts resolve to the original. Items the viewer may not see are dropped. */
export async function presentPosts(docs: PostDoc[], v: Viewer, depth = 0): Promise<PostDto[]> {
  if (!docs.length) return [];
  const originals = docs.some((d) => d.repostOf) ? await Post.find({ _id: { $in: docs.filter((d) => d.repostOf).map((d) => d.repostOf!) } }).lean() : [];
  const byId = new Map(originals.map((o) => [String(o._id), o]));
  const pairs = docs.map((d) => ({ d: d.repostOf ? byId.get(String(d.repostOf)) : d, by: d.repostOf ? String(d.authorId) : null })).filter((x): x is { d: PostDoc; by: string | null } => Boolean(x.d && canSee(x.d, v)));
  const ids = pairs.map((p) => p.d._id);
  const none = Promise.resolve([] as never[]);
  const [people, media, likes, marks, reposts, votes, quotes] = await Promise.all([
    cards(pairs.flatMap((p) => [p.d.authorId, ...(p.by ? [p.by] : [])])),
    Media.find({ _id: { $in: pairs.flatMap((p) => p.d.mediaIds) } }).lean(),
    v.id ? Reaction.find({ userId: v.id, targetType: 'post', targetId: { $in: ids } }, 'targetId').lean() : none,
    v.id ? Bookmark.find({ userId: v.id, postId: { $in: ids } }, 'postId').lean() : none,
    v.id ? Post.find({ authorId: v.id, repostOf: { $in: ids } }, 'repostOf').lean() : none,
    v.id ? PollVote.find({ userId: v.id, postId: { $in: ids } }, 'postId optionId').lean() : none,
    depth === 0 ? Post.find({ _id: { $in: pairs.flatMap((p) => (p.d.quoteOf ? [p.d.quoteOf] : [])) } }).lean().then((q) => presentPosts(q, v, 1)) : none,
  ]);
  const [groups, parents] = await Promise.all([Community.find({ _id: { $in: pairs.flatMap((p) => (p.d.communityId ? [p.d.communityId] : [])) } }, 'slug name').lean(), Post.find({ _id: { $in: pairs.flatMap((p) => (p.d.remixOf ? [p.d.remixOf] : [])) } }).lean()]);
  const gm = new Map(groups.map((g) => [String(g._id), { slug: g.slug, name: g.name }])), pc = await cards(parents.map((x) => x.authorId)), pmap = new Map(parents.map((x) => [String(x._id), x]));
  // The original creator stays credited even when their post is gone or hidden from this viewer.
  const credit = (d: PostDoc) => { const o = d.remixOf ? pmap.get(String(d.remixOf)) : null; return !d.remixOf ? null : { id: o && canSee(o, v) ? String(d.remixOf) : '', username: (o && pc.get(String(o.authorId))?.username) || 'unavailable' }; };
  const mm = new Map(media.map((m) => [String(m._id), m]));
  const liked = new Set(likes.map((l) => String(l.targetId))), marked = new Set(marks.map((l) => String(l.postId))), rep = new Set(reposts.map((l) => String(l.repostOf)));
  const vote = new Map(votes.map((x) => [String(x.postId), String(x.optionId)])), quote = new Map((quotes as PostDto[]).map((q) => [q.id, q]));
  return pairs.map(({ d, by }): PostDto => {
    const id = String(d._id), author = String(d.authorId);
    const q = d.quoteOf ? quote.get(String(d.quoteOf)) ?? null : null;
    return {
      id, kind: d.kind as PostDto['kind'], author: people.get(author)!, text: d.text,
      media: d.mediaIds.flatMap((m) => { const x = mm.get(String(m)); return x ? [mediaDto(x)] : []; }),
      topics: d.topics as PostDto['topics'], memeCategory: (d.memeCategory ?? null) as PostDto['memeCategory'], hashtags: d.hashtags, visibility: d.visibility as PostDto['visibility'],
      aiAssisted: d.aiAssisted, altText: d.altText ?? null,
      poll: d.poll ? {
        options: d.poll.options.map((o) => ({ id: String(o._id), text: o.text ?? '', votes: o.votes })), totalVotes: d.poll.options.reduce((s, o) => s + o.votes, 0),
        myVote: vote.get(id) ?? null, endsAt: d.poll.endsAt!.toISOString(), closed: +d.poll.endsAt! < Date.now(),
      } : null,
      quoteOf: q, quoteUnavailable: Boolean(d.quoteOf && !q), repostedBy: by ? people.get(by)! : null,
      counts: { likes: d.counts!.likes, comments: d.counts!.comments, reposts: d.counts!.reposts, bookmarks: author === v.id ? d.counts!.bookmarks : 0, views: d.counts!.views },
      viewer: { liked: liked.has(id), bookmarked: marked.has(id), reposted: rep.has(id), isAuthor: author === v.id, followState: followState(v, author) },
      editedAt: d.editedAt?.toISOString() ?? null, createdAt: d.createdAt.toISOString(), isDemo: d.isDemo,
      title: d.title ?? null, thread: d.thread ?? [], community: d.communityId ? gm.get(String(d.communityId)) ?? null : null, remixOf: credit(d), allowRemix: d.allowRemix !== false, remixes: d.remixes ?? 0,
    };
  });
}
/** Loads posts by id and keeps the given order. */
export async function presentByIds(ids: string[], v: Viewer) {
  const docs = await Post.find({ _id: { $in: ids } }).lean();
  const m = new Map(docs.map((d) => [String(d._id), d]));
  return presentPosts(ids.flatMap((i) => (m.has(i) ? [m.get(i)!] : [])), v);
}
interface CommentDoc { _id: Id; postId: Id; parentId?: Id | null; authorId: Id; text: string; likes: number; replyCount: number; deletedAt?: Date | null; createdAt: Date }
export async function presentComments(rows: CommentDoc[], v: Viewer): Promise<CommentDto[]> {
  const [people, likes] = await Promise.all([cards(rows.map((r) => r.authorId)), v.id ? Reaction.find({ userId: v.id, targetType: 'comment', targetId: { $in: rows.map((r) => r._id) } }, 'targetId').lean() : []]);
  const liked = new Set(likes.map((l) => String(l.targetId)));
  return rows.map((r) => ({
    id: String(r._id), postId: String(r.postId), parentId: r.parentId ? String(r.parentId) : null, author: r.deletedAt ? GONE : people.get(String(r.authorId))!, text: r.deletedAt ? '' : r.text,
    likes: r.likes, liked: liked.has(String(r._id)), replyCount: r.replyCount, deleted: Boolean(r.deletedAt), createdAt: r.createdAt.toISOString(), isMine: String(r.authorId) === v.id,
  }));
}
export async function presentNotifications(rows: { _id: Id; actorId?: Id | null; type: string; postId?: Id | null; text?: string | null; readAt?: Date | null; createdAt: Date }[]): Promise<AppNotification[]> {
  const people = await cards(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])));
  return rows.map((r) => ({ id: String(r._id), type: r.type as AppNotification['type'], actor: r.actorId ? people.get(String(r.actorId))! : null, postId: r.postId ? String(r.postId) : null, text: r.text ?? null, read: Boolean(r.readAt), createdAt: r.createdAt.toISOString() }));
}
