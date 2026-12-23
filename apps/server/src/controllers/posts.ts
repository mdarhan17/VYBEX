import { commentBody, createPostBody, editPostBody, feedQuery, memeQuery, pageQuery, reportBody, voteBody, z } from '@vybex/validation';
import { Bookmark, MemeTemplate } from '../models/index.js';
import { requireFlag } from '../services/flags.js';
import * as feed from '../services/feed.js';
import { report } from '../services/moderation.js';
import * as posts from '../services/posts.js';
import { presentByIds, presentPosts } from '../services/present.js';
import { loadViewer } from '../services/viewer.js';
import { before, paginate } from '../utils/cursor.js';
import { createRoutes } from '../utils/route.js';
const V = (u: { id: string }) => loadViewer(u.id);

const p = createRoutes('/posts');
export const postRoutes = p.router;
const act = { max: 200, perSec: 60 };
p.add('post', '/', 'Publish a post', { auth: 'verified', body: createPostBody, status: 201, limit: { max: 30, perSec: 600 } }, async ({ user, body }) => { if (body.kind === 'short') await requireFlag('shorts'); return posts.createPost(user.id, body, await V(user)); });
p.add('get', '/bookmarks', 'Your saved posts', { query: pageQuery }, async ({ user, query }) => { const r = paginate(await Bookmark.find({ userId: user.id, ...before(query.cursor) }).sort({ _id: -1 }).limit(query.limit + 1).lean(), query.limit); return { items: await presentByIds(r.rows.map((b) => String(b.postId)), await V(user)), nextCursor: r.nextCursor }; });
p.add('get', '/tag/:tag', 'Posts with a hashtag', { params: z.object({ tag: z.string().trim().toLowerCase().min(1).max(40) }), query: pageQuery }, async ({ user, params, query }) => { const v = await V(user); return feed.filteredFeed({ $and: [await feed.publicFilter(v), { hashtags: params.tag }] }, query, v); });
p.add('get', '/:id', 'One post', {}, async ({ user, params }) => { const v = await V(user); return (await presentPosts([await posts.visiblePost(params.id!, v)], v))[0]; });
p.add('patch', '/:id', 'Edit your post', { body: editPostBody }, async ({ user, params, body }) => posts.editPost(params.id!, await V(user), body.text));
p.add('delete', '/:id', 'Delete your post', {}, async ({ user, params }) => posts.deletePost(params.id!, await V(user)));
for (const [path, fn, word] of [['like', posts.likePost, 'Like'], ['bookmark', posts.bookmarkPost, 'Save'], ['repost', posts.repost, 'Repost']] as const) {
  p.add('post', `/:id/${path}`, word, { auth: path === 'bookmark' ? 'user' : 'verified', limit: act }, async ({ user, params }) => fn(params.id!, await V(user), true));
  p.add('delete', `/:id/${path}`, `Undo ${word.toLowerCase()}`, { limit: act }, async ({ user, params }) => fn(params.id!, await V(user), false));
}
p.add('get', '/:id/chain', 'A meme and all its remixes', {}, async ({ user, params }) => posts.memeChain(params.id!, await V(user)));
p.add('post', '/:id/view', 'Count a view', { limit: act }, async ({ user, params }) => posts.viewPost(params.id!, await V(user)));
p.add('post', '/:id/share', 'Record a share', { limit: act }, async ({ user, params }) => posts.sharePost(params.id!, await V(user)));
p.add('post', '/:id/hide', 'Not interested', {}, async ({ user, params }) => posts.hidePost(params.id!, await V(user)));
p.add('post', '/:id/vote', 'Vote in a poll', { auth: 'verified', body: voteBody }, async ({ user, params, body }) => posts.votePoll(params.id!, await V(user), body.optionId));
p.add('get', '/:id/comments', 'Comments on a post', { query: pageQuery }, async ({ user, params, query }) => posts.listComments(params.id!, await V(user), query, null));
p.add('get', '/:id/comments/:commentId/replies', 'Replies to a comment', { query: pageQuery }, async ({ user, params, query }) => posts.listComments(params.id!, await V(user), query, params.commentId!));
p.add('post', '/:id/comments', 'Comment or reply', { auth: 'verified', body: commentBody, status: 201, limit: { max: 40, perSec: 300 } }, async ({ user, params, body }) => posts.addComment(params.id!, await V(user), body));

const c = createRoutes('/comments');
export const commentRoutes = c.router;
c.add('delete', '/:id', 'Delete a comment', {}, async ({ user, params }) => posts.deleteComment(params.id!, await V(user)));
c.add('post', '/:id/like', 'Like a comment', { auth: 'verified', limit: act }, async ({ user, params }) => posts.likeComment(params.id!, await V(user), true));
c.add('delete', '/:id/like', 'Undo a comment like', { limit: act }, async ({ user, params }) => posts.likeComment(params.id!, await V(user), false));

const f = createRoutes('/feed');
export const feedRoutes = f.router;
f.add('get', '/', 'Home feed', { query: feedQuery }, async ({ user, query }) => feed.homeFeed(query, await V(user)));
f.add('get', '/shorts', 'Shorts feed', { query: pageQuery }, async ({ user, query }) => feed.shortsFeed(query, await V(user)));
f.add('get', '/memes', 'Meme feed', { query: memeQuery }, async ({ user, query }) => feed.memeFeed(query, await V(user)));
f.add('get', '/memes/of-the-day', 'Strongest meme of the last 24 hours', {}, async ({ user }) => feed.memeOfTheDay(await V(user)));
f.add('get', '/memes/templates', 'Meme templates', { query: z.object({ q: z.string().max(60).optional() }) }, async ({ query }) => {
  const rows = await MemeTemplate.find().sort({ name: 1 }).limit(200).lean(), q = query.q?.toLowerCase();
  return { items: rows.filter((t) => !q || t.name.toLowerCase().includes(q) || t.tags.some((x) => x.includes(q))).map((t) => ({ id: String(t._id), name: t.name, imageUrl: t.imageUrl, width: t.width, height: t.height, tags: t.tags, boxes: t.boxes })) };
});

const r = createRoutes('/reports');
export const reportRoutes = r.router;
r.add('post', '/', 'Report a user, post, comment or message', { body: reportBody, status: 201, limit: { max: 30, perSec: 3600 } }, async ({ user, body }) => { await report(await V(user), body); return { received: true }; });
