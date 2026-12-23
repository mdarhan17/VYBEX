import { randomBytes } from 'node:crypto';
import { copyFile, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose, { Types } from 'mongoose';
import { extractHashtags, type Interest, type MemeCategory } from '@vybex/shared';
import { connectDb, disconnectDb } from '../config/db.js';
import { env, isProd } from '../config/env.js';
import { closeRedis, redis } from '../config/redis.js';
import { closeQueues, queues } from '../jobs/queues.js';
import * as M from '../models/index.js';
import { ensureFlags } from '../services/flags.js';
import { ingest, processVideo } from '../services/media.js';
import { refreshTrends } from '../services/trends.js';
import { hashPassword } from '../utils/crypto.js';

if (isProd) { console.error('Seeding is for development only.'); process.exit(1); }
const assets = resolve(fileURLToPath(new URL('../../seed-assets', import.meta.url)));
const reset = process.argv.includes('--reset');
await connectDb();
if ((await M.User.exists({})) && !reset) { console.log('The database already has users. To erase it and start again, run: npm run seed:reset'); await disconnectDb(); closeRedis(); process.exit(0); }
if (reset) {
  for (const m of Object.values(mongoose.models)) await m.deleteMany({});
  const keys = [...(await redis.keys('feed:*')), ...(await redis.keys('view:*')), ...(await redis.keys('ai:*')), 'trends:run'];
  await redis.del(...keys);
}
const H = 36e5, now = Date.now();
/** Ids carry their creation time, and every list sorts by id, so demo posts need ids from the past. */
const idAt = (t: number) => new Types.ObjectId(Math.floor(t / 1000).toString(16).padStart(8, '0') + randomBytes(8).toString('hex'));
let s = 42; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const tmp = await mkdtemp(join(tmpdir(), 'vybex-seed-'));
const load = async (owner: string, file: string) => { const t = join(tmp, randomBytes(6).toString('hex')); await copyFile(join(assets, file), t); const m = await ingest(owner, t); await M.Media.updateOne({ _id: m.id }, { inUse: true }); return m; };

const PASSWORD = 'vybexdemo1', passwordHash = await hashPassword(PASSWORD);
type P = [string, string, string, string, string, Interest[]];
const PEOPLE: P[] = [
  ['meera', 'Meera Nair', 'IN', 'ml', 'Draws small round creatures with big feelings. Kochi.', ['memes', 'comedy', 'photography']], ['arjun', 'Arjun Shetty', 'IN', 'kn', 'Backend by day, broken builds by night.', ['technology', 'gaming', 'education']],
  ['sofia', 'Sofia Ramos', 'BR', 'pt', 'Food first, questions later.', ['travel', 'photography', 'music']], ['kabir', 'Kabir Menon', 'IN', 'en', 'Ranked matches and regret.', ['gaming', 'anime', 'memes']],
  ['ngozi', 'Ngozi Bello', 'NG', 'en', 'Runs a tiny studio. Talks about money without the shouting.', ['business', 'education', 'fashion']], ['leo', 'Leo Hartmann', 'DE', 'en', 'Beats made on the train.', ['music', 'movies', 'technology']],
  ['hana', 'Hana Mori', 'JP', 'en', 'Film photos, night walks, vending machine reviews.', ['photography', 'anime', 'travel']], ['diego', 'Diego Paz', 'US', 'es', 'Slow runner. Fast snacker.', ['fitness', 'sports', 'comedy']],
  ['fathima', 'Fathima K', 'IN', 'ml', 'Physics teacher. Explains things with toast.', ['education', 'comedy', 'regional']], ['tariq', 'Tariq Aziz', 'AE', 'ar', 'Collects bad movie sequels.', ['movies', 'memes', 'comedy']],
];
const ids: Record<string, string> = {};
async function person([username, displayName, country, language, bio, interests]: P, i: number, extra: { email?: string; role?: 'admin' | 'moderator' } = {}) {
  const _id = idAt(now - (60 + i) * 24 * H), id = String(_id); ids[username] = id;
  await M.User.create({ _id, email: extra.email ?? `${username}@demo.vybex.test`, emailVerified: true, passwordHash, dateOfBirth: new Date(Date.UTC(1994 + (i % 8), i % 12, 10)), role: extra.role ?? 'user', isDemo: true });
  const avatar = PEOPLE.some((p) => p[0] === username) ? (await load(id, `avatars/${username}.webp`)).url : null;
  await M.Profile.create({ _id, username, displayName, bio, country, language, interests, avatarUrl: avatar, onboarded: true, isDemo: true });
}
console.log('Creating people…');
for (const [i, p] of PEOPLE.entries()) await person(p, i);
await person(['demo', 'Demo User', 'IN', 'en', 'The account to try VYBEX with.', ['memes', 'technology', 'gaming', 'photography']], 11, { email: 'demo@demo.vybex.test' });
await person(['vybex_admin', 'VYBEX Admin', 'IN', 'en', 'Runs the admin panel.', ['technology']], 12, { email: 'admin@demo.vybex.test', role: 'admin' });
await person(['vybex_mod', 'VYBEX Moderator', 'IN', 'en', 'Handles reports.', ['technology']], 13, { email: 'mod@demo.vybex.test', role: 'moderator' });
const crowd = PEOPLE.map((p) => p[0]);

const inc = async (from: string, to: string) => { await M.Follow.create({ from: ids[from], to: ids[to] }); await M.Profile.updateOne({ _id: ids[from] }, { $inc: { 'counts.following': 1 } }); await M.Profile.updateOne({ _id: ids[to] }, { $inc: { 'counts.followers': 1 } }); };
for (const a of crowd) for (const b of crowd) if (a !== b && rnd() < 0.45) await inc(a, b);
for (const b of ['meera', 'arjun', 'hana', 'fathima']) await inc('demo', b);
for (const a of ['meera', 'arjun', 'kabir']) await inc(a, 'demo');

console.log('Creating posts…');
interface PostIn { by: string; kind: 'text' | 'image' | 'short' | 'meme' | 'poll'; text: string; files?: string[]; topics: Interest[]; cat?: MemeCategory; h: number; alt?: string; poll?: string[]; quote?: Types.ObjectId }
const made: { id: Types.ObjectId; by: string; h: number; tags: string[]; topics: string[]; country: string }[] = [];
async function post(p: PostIn) {
  const owner = ids[p.by]!, _id = idAt(now - p.h * H), at = new Date(now - p.h * H), tags = extractHashtags(p.text), country = PEOPLE.find((x) => x[0] === p.by)![2];
  const media = [];
  for (const f of p.files ?? []) { const m = await load(owner, f); if (m.type === 'video') await processVideo(m.id); media.push(m.id); }
  await M.Post.collection.insertOne(new M.Post({ _id, authorId: owner, kind: p.kind, text: p.text, mediaIds: media, topics: p.topics, memeCategory: p.cat ?? null, hashtags: tags, country, altText: p.alt ?? null, isDemo: true, createdAt: at, updatedAt: at, ...(p.quote ? { quoteOf: p.quote } : {}), poll: p.poll ? { options: p.poll.map((text) => ({ text })), endsAt: new Date(now + 48 * H) } : null }).toObject() as never);
  await M.Profile.updateOne({ _id: owner }, { $inc: { 'counts.posts': 1 } });
  for (const tag of tags) await M.Hashtag.updateOne({ tag }, { $inc: { posts: 1 } }, { upsert: true });
  await engage(owner, { id: _id, tags, topics: p.topics, country }, 'post', 3, p.h);
  made.push({ id: _id, by: p.by, h: p.h, tags, topics: p.topics, country }); return _id;
}
async function engage(user: string, p: { id: Types.ObjectId; tags: string[]; topics: string[]; country: string }, type: string, weight: number, h: number) {
  if (h > 180) return; const at = new Date(now - h * H), who = PEOPLE.find((x) => ids[x[0]] === user);
  await M.Engagement.collection.insertOne({ userId: new Types.ObjectId(user), postId: p.id, type, weight, tags: p.tags, topics: p.topics, country: who?.[2] ?? 'IN', isDemo: true, createdAt: at, updatedAt: at } as never);
}
const mf = JSON.parse(await readFile(join(assets, 'manifest.json'), 'utf8')) as { templates: { slug: string; name: string; width: number; height: number; tags: string[]; boxes: object[] }[]; memes: { file: string; category: MemeCategory; text: string; alt: string }[] };
for (const t of mf.templates) await M.MemeTemplate.create({ ...t, imageUrl: (await load(ids.meera!, `templates/${t.slug}.webp`)).url! });
const memers = ['meera', 'arjun', 'arjun', 'tariq', 'ngozi', 'kabir', 'fathima', 'fathima', 'meera', 'arjun', 'kabir', 'tariq', 'diego', 'meera'];
for (const [i, m] of mf.memes.entries()) await post({ by: memers[i]!, kind: 'meme', text: m.text, files: [`memes/${m.file}`], topics: m.category === 'gaming' ? ['memes', 'gaming'] : m.category === 'coding' ? ['memes', 'technology'] : m.category === 'movies' ? ['memes', 'movies'] : m.category === 'regional' ? ['memes', 'regional'] : ['memes', 'comedy'], cat: m.category, h: 2 + i * 3.7, alt: m.alt });
const PHOTOS: [string, string, string[], Interest[], string][] = [
  ['hana', 'Ridge line at golden hour. Waited two hours for eleven good minutes. #filmphoto #goldenhour', ['photos/0.webp'], ['photography', 'travel'], 'Layered orange hills under a low sun'], ['sofia', 'Moon was doing the most tonight #nightwalk', ['photos/1.webp', 'photos/4.webp'], ['travel', 'photography'], 'Dark blue hills and a bright moon'],
  ['hana', 'Three mornings, same hill. Swipe. #filmphoto', ['photos/2.webp', 'photos/3.webp', 'photos/6.webp'], ['photography'], 'The same hills in green, pink and teal light'], ['diego', 'Took the long way home and it was correct #longrun', ['photos/5.webp'], ['fitness', 'travel'], 'Yellow hills in morning haze'],
];
for (const [i, p] of PHOTOS.entries()) await post({ by: p[0], kind: 'image', text: p[1], files: p[2], topics: p[3], alt: p[4], h: 5 + i * 9 });
const SHORTS: [string, string, string, Interest[]][] = [['leo', 'made this beat between two stations #beats #madeonthetrain', 'dance', ['music']], ['meera', 'they have places to be #goose #animation', 'goose', ['comedy', 'memes']], ['diego', 'loading personality, please wait #coffee', 'coffee', ['comedy']], ['arjun', 'it compiled. then it ran. #coding #debugging', 'code', ['technology', 'comedy']]];
for (const [i, p] of SHORTS.entries()) await post({ by: p[0], kind: 'short', text: p[1], files: [`shorts/${p[2]}.mp4`], topics: p[3], h: 3 + i * 7 });
const first = await post({ by: 'ngozi', kind: 'text', text: 'Unpopular budgeting advice: track one number, not twenty. Mine is "days until I need new income". It changes every decision I make. #smallbusiness', topics: ['business', 'education'], h: 6 });
await post({ by: 'arjun', kind: 'text', text: 'Good error messages are a feature. "Something went wrong" is me shrugging at you in Helvetica. #coding', topics: ['technology'], h: 9 });
await post({ by: 'fathima', kind: 'text', text: 'Told my class that toast lands butter-side down because of table height, not bad luck. Lost twenty minutes to toast. Worth it. #physics', topics: ['education', 'comedy'], h: 14 });
await post({ by: 'diego', kind: 'text', text: 'The snack math on this checks out. Days until I need new samosas: zero. #smallbusiness', topics: ['comedy'], h: 4, quote: first });
const poll = await post({ by: 'tariq', kind: 'poll', text: 'Which sequel nobody asked for would you still watch? #movies', topics: ['movies', 'comedy'], h: 7, poll: ['The Commute 2', 'Toast: Origins', 'Monday Returns', 'Goose vs Everyone'] });
await post({ by: 'kabir', kind: 'poll', text: 'Best time to queue ranked? #gaming', topics: ['gaming'], h: 11, poll: ['After dinner', '2 am, no regrets', 'Never, touch grass'] });

console.log('Creating likes, comments and votes…');
const LINES = ['This is my entire week.', 'Sending this to my manager. Brave of me.', 'The eyes. The EYES.', 'Saved for the next exam.', 'I feel seen and I do not like it.', 'How long did this take you?', 'Showed my mum. She said "who is this duck".', 'The colours are unreal.', 'Adding this to the group chat.', 'Third time today I came back to this.'];
const REPLIES = ['Same here.', 'About an hour, mostly the eyes.', 'It is a goose. Tell her it matters.', 'Brave. Update us.'];
for (const p of made) {
  let likes = 0, comments = 0;
  for (const u of crowd) {
    if (u === p.by) continue;
    const h = Math.max(0.1, p.h * rnd());
    if (rnd() < 0.62) { await M.Reaction.create({ userId: ids[u], targetType: 'post', targetId: p.id }); likes++; await engage(ids[u]!, p, 'like', 1, h); }
    if (rnd() < 0.2) {
      const at = now - h * H, cid = idAt(at), hasReply = rnd() < 0.35; comments++;
      await M.Comment.collection.insertOne({ _id: cid, postId: p.id, authorId: new Types.ObjectId(ids[u]!), text: pick(LINES), likes: 0, replyCount: hasReply ? 1 : 0, deletedAt: null, createdAt: new Date(at), updatedAt: new Date(at) } as never); await engage(ids[u]!, p, 'comment', 2, h);
      if (hasReply) { const r = now - h * H * 0.6; comments++; await M.Comment.collection.insertOne({ _id: idAt(r), postId: p.id, authorId: new Types.ObjectId(ids[p.by]!), parentId: cid, text: pick(REPLIES), likes: 0, replyCount: 0, deletedAt: null, createdAt: new Date(r), updatedAt: new Date(r) } as never); }
    }
  }
  await M.Post.updateOne({ _id: p.id }, { 'counts.likes': likes, 'counts.comments': comments });
}
const pd = (await M.Post.findById(poll).lean())!;
for (const u of crowd.filter((x) => x !== 'tariq')) { const o = pick(pd.poll!.options); await M.PollVote.create({ userId: ids[u], postId: poll, optionId: o._id }); await M.Post.updateOne({ _id: poll, 'poll.options._id': o._id }, { $inc: { 'poll.options.$.votes': 1 } }); }

console.log('Creating chats…');
async function chat(members: string[], lines: [string, string][], title?: string, unread = 0) {
  const c = await M.Conversation.create({ type: title ? 'group' : 'direct', title: title ?? null, createdBy: ids[members[0]!], lastSeq: lines.length, ...(title ? {} : { directKey: members.map((m) => ids[m]!).sort().join(':') }) });
  let last; for (const [i, [who, text]] of lines.entries()) { const at = new Date(now - (lines.length - i) * 7 * 60_000 - rnd() * 60_000); last = idAt(+at); await M.Message.collection.insertOne({ _id: last, conversationId: c._id, senderId: new Types.ObjectId(ids[who]!), seq: i + 1, clientId: randomBytes(8).toString('hex'), text, replyToId: null, sharedPostId: null, deletedAt: null, editedAt: null, createdAt: at, updatedAt: at } as never); }
  await M.Conversation.updateOne({ _id: c._id }, { lastMessageId: last });
  await M.ConversationMember.insertMany(members.map((m, i) => ({ conversationId: c._id, userId: ids[m], role: i === 0 && title ? 'admin' : 'member', lastReadSeq: m === 'demo' ? lines.length - unread : lines.length, lastDeliveredSeq: lines.length, activityAt: new Date(now - 60_000 * (title ? 20 : 5) * members.length) })));
}
await chat(['demo', 'meera'], [['meera', 'are you joining the meme jam on saturday?'], ['demo', 'depends. is there food'], ['meera', 'there is a goose'], ['demo', 'that is not what I asked'], ['meera', 'there is a goose AND samosas'], ['meera', 'bring your worst idea']], undefined, 2);
await chat(['demo', 'arjun'], [['arjun', 'pushed the fix'], ['demo', 'which one'], ['arjun', 'the one for the fix I pushed yesterday'], ['demo', 'beautiful. circular. perfect.']]);
await chat(['kabir', 'demo', 'arjun', 'hana'], [['kabir', 'ranked tonight, 9 sharp'], ['hana', '9 sharp like last time, when it was 10:40?'], ['kabir', 'I was warming up'], ['arjun', 'for 100 minutes'], ['hana', 'I will bring vending machine coffee']], 'Tournament of regret', 3);
console.log('Creating stories, communities, battles and remixes…');
for (const [who, file, caption] of [['meera', 'photos/3.webp', 'drawing break'], ['hana', 'photos/1.webp', 'last light'], ['hana', 'photos/6.webp', ''], ['arjun', 'memes/09.webp', 'mood']] as const) {
  const t = join(tmp, randomBytes(6).toString('hex')); await copyFile(join(assets, file), t); const expiresAt = new Date(now + 20 * H), m = await ingest(ids[who]!, t, 'story'); await M.Media.updateOne({ _id: m.id }, { inUse: true, expiresAt }); await M.Story.create({ userId: ids[who], mediaId: m.id, caption, expiresAt });
}
const COMM: [string, string, string, string, string[], string[], boolean][] = [['goose-appreciation', 'Goose Appreciation', 'meera', 'Geese in charge of things.', ['Every post must respect the goose.', 'No duck slander.'], ['kabir', 'arjun', 'demo', 'tariq'], false], ['kochi-photo-walks', 'Kochi Photo Walks', 'hana', 'Sunday walks, slow cameras.', ['Credit other photographers.'], ['meera', 'sofia', 'fathima'], false], ['builders-only', 'Builders Only', 'arjun', 'Side projects, shown early.', ['Show work, not plans.'], ['leo', 'ngozi'], true]];
for (const [slug, name, owner, description, rules, folk, isPrivate] of COMM) {
  const c = await M.Community.create({ slug, name, description, rules, isPrivate, ownerId: ids[owner], members: folk.length + 1, isDemo: true });
  await M.CommunityMember.insertMany([{ communityId: c._id, userId: ids[owner], role: 'owner' }, ...folk.map((u, i) => ({ communityId: c._id, userId: ids[u], role: i === 0 ? 'moderator' : 'member' }))]);
  const id = await post({ by: owner, kind: 'text', text: { 'goose-appreciation': 'Spotted one directing traffic near the bus stand. It was doing a better job than the signal.', 'kochi-photo-walks': 'Next walk starts at the ferry jetty, 6:15 am. Bring one lens and no plans.', 'builders-only': 'Week 3: the app opens. It also closes. Progress.' }[slug]!, topics: ['comedy'], h: 8 });
  await M.Post.updateOne({ _id: id }, { communityId: c._id, audience: isPrivate ? 'community' : 'public' }); await M.Community.updateOne({ _id: c._id }, { posts: 1 });
}
const memes = made.filter((p) => p.topics[0] === 'memes'), rootMeme = memes[0]!, second = memes.find((m) => m.by === 'kabir')!, third = memes.find((m) => m.by === 'tariq')!;
await M.Post.updateOne({ _id: second.id }, { remixOf: rootMeme.id, remixRoot: rootMeme.id }); await M.Post.updateOne({ _id: third.id }, { remixOf: second.id, remixRoot: rootMeme.id }); await M.Post.updateMany({ _id: { $in: [rootMeme.id, second.id] } }, { remixes: 1 });
const va = memes.find((m) => m.by === 'arjun')!, vb = memes.find((m) => m.by === 'fathima')!, battle = await M.MemeBattle.create({ aId: ids.arjun, bId: ids.fathima, aPost: va.id, bPost: vb.id, theme: 'Things that should have been simple', hours: 72, status: 'open', endsAt: new Date(now + 60 * H) });
for (const u of ['meera', 'kabir', 'leo', 'hana', 'sofia']) { const choice = rnd() < 0.5 ? 'a' as const : 'b' as const; await M.MemeVote.create({ battleId: battle._id, userId: ids[u], choice }); await M.MemeBattle.updateOne({ _id: battle._id }, { $inc: choice === 'a' ? { votesA: 1 } : { votesB: 1 } }); }
const thread = made.find((m) => m.by === 'ngozi' && m.topics[0] === 'business')!; await M.Post.updateOne({ _id: thread.id }, { thread: ['How to find it: take what is in the account, divide by what one ordinary day costs you. No app needed.', 'Mine was 41 in March. It is 96 now. I did not earn more. I stopped saying yes to small monthly things.'] });
await M.Notification.insertMany([{ userId: ids.demo, actorId: ids.meera, type: 'follow' }, { userId: ids.demo, actorId: ids.kabir, type: 'follow' }, { userId: ids.demo, type: 'system', text: 'Welcome to VYBEX. This is demo data, so nobody here is real.' }]);
await ensureFlags(); await refreshTrends();
await queues().video.drain();
console.log(`\nDone. Every demo account uses the password: ${PASSWORD}\n  App:       demo\n  Admin:     vybex_admin\n  Moderator: vybex_mod\nDatabase: ${env.MONGO_URL.replace(/\/\/.*@/, '//***@')}`);
await closeQueues(); await disconnectDb(); closeRedis();
