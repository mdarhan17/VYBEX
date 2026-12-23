import { tmpdir } from 'node:os';
import multer from 'multer';
import { COUNTRIES, LIMITS, type PublicConfig } from '@vybex/shared';
import { aiCaptionBody, aiChatBody, aiPostBody, aiRewriteBody, pageQuery, z } from '@vybex/validation';
import { env, isProd, list } from '../config/env.js';
import { Media, Notification } from '../models/index.js';
import * as ai from '../services/ai/index.js';
import { provider } from '../services/ai/providers.js';
import { allFlags, requireFlag } from '../services/flags.js';
import { ingest } from '../services/media.js';
import { mediaDto, presentNotifications } from '../services/present.js';
import * as find from '../services/search.js';
import { socialEnabled } from '../services/social.js';
import { getTrends } from '../services/trends.js';
import { loadViewer } from '../services/viewer.js';
import { badRequest, notFound } from '../utils/errors.js';
import { before, paginate } from '../utils/cursor.js';
import { createRoutes } from '../utils/route.js';

const m = createRoutes('/media');
export const mediaRoutes = m.router;
const upload = multer({ dest: tmpdir(), limits: { fileSize: LIMITS.videoBytes, files: 1, fields: 2 } });
m.add('post', '/', 'Upload one image or video in the "file" field', { auth: 'verified', status: 201, multipart: true, query: z.object({ purpose: z.enum(['post', 'chat', 'voice', 'story', 'snap']).default('post') }), limit: { max: 60, perSec: 600 }, pre: [upload.single('file')] }, async ({ user, req, query }) => { await requireFlag('uploads'); if (!req.file) throw badRequest('Choose a file first'); return ingest(user.id, req.file.path, query.purpose); });
m.add('get', '/:id', 'Processing status of your upload', {}, async ({ user, params }) => { const x = await Media.findOne({ _id: params.id, ownerId: user.id }).lean(); if (!x) throw notFound(); return mediaDto(x); });

const n = createRoutes('/notifications');
export const notificationRoutes = n.router;
n.add('get', '/', 'Your notifications', { query: pageQuery }, async ({ user, query }) => { const p = paginate(await Notification.find({ userId: user.id, ...before(query.cursor) }).sort({ _id: -1 }).limit(query.limit + 1).lean(), query.limit); return { items: await presentNotifications(p.rows), nextCursor: p.nextCursor }; });
n.add('get', '/unread', 'Unread count', {}, async ({ user }) => ({ count: await Notification.countDocuments({ userId: user.id, readAt: null }) }));
n.add('post', '/read', 'Mark all as read', {}, async ({ user }) => { await Notification.updateMany({ userId: user.id, readAt: null }, { readAt: new Date() }); });

const s = createRoutes('/search');
export const searchRoutes = s.router;
const q = z.string().trim().min(1).max(80);
s.add('get', '/', 'Search people, posts, memes, Shorts and tags', { query: pageQuery.extend({ q, type: z.enum(['people', 'posts', 'memes', 'shorts', 'tags']).default('people') }), limit: { max: 60, perSec: 60 } }, async ({ user, query }) => find.search(query, await loadViewer(user.id)));
s.add('get', '/suggest', 'Suggestions while typing', { query: z.object({ q }), limit: { max: 120, perSec: 60 } }, async ({ user, query }) => find.suggest(query.q, await loadViewer(user.id)));
s.add('get', '/trends', 'Trending hashtags, worldwide or for one country', { query: z.object({ scope: z.enum(['world', ...COUNTRIES.map((c) => c.code)] as [string, ...string[]]).default('world') }) }, async ({ query }) => getTrends(query.scope));

const a = createRoutes('/ai');
export const aiRoutes = a.router;
const slow = { max: 15, perSec: 60 };
a.add('post', '/meme-captions', 'Suggest meme captions', { auth: 'verified', body: aiCaptionBody, limit: slow }, async ({ user, body }) => ai.memeCaptions(user.id, body));
a.add('post', '/post-help', 'Suggest captions, hashtags or ideas', { auth: 'verified', body: aiPostBody, limit: slow }, async ({ user, body }) => ai.postHelp(user.id, body));
a.add('post', '/rewrite', 'Rewrite or translate a draft message, with consent', { auth: 'verified', body: aiRewriteBody, limit: slow }, async ({ user, body }) => ai.rewrite(user.id, body));
a.add('post', '/chat', 'Ask VYBE AI', { auth: 'verified', body: aiChatBody, limit: slow }, async ({ user, body }) => ai.chat(user.id, body));
a.add('get', '/chats', 'Past AI conversations', {}, async ({ user }) => ai.listChats(user.id));
a.add('get', '/chats/:id', 'One AI conversation', {}, async ({ user, params }) => ai.getChat(user.id, params.id!));
a.add('delete', '/chats/:id', 'Delete an AI conversation', {}, async ({ user, params }) => ai.deleteChat(user.id, params.id!));

const c = createRoutes('/config');
export const configRoutes = c.router;
c.add('get', '/', 'What this server supports', { auth: 'none' }, async (): Promise<PublicConfig> => ({
  isDevelopment: !isProd, auth: { ...socialEnabled, googleClientId: list(env.GOOGLE_CLIENT_IDS)[0] ?? null, phone: false, emailDelivery: env.SMTP_URL ? 'smtp' : 'dev' },
  ai: { enabled: Boolean(provider), provider: provider?.name ?? 'off', isMock: provider?.isMock ?? false }, push: env.EXPO_PUSH_ENABLED, features: await allFlags(),
}));
