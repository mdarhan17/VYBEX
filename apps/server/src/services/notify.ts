import { Block, Mute, Notification, Profile } from '../models/index.js';
import type { AppNotification } from '@vybex/shared';
import { isDuplicate } from '../config/db.js';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';
import { enqueuePush } from '../jobs/queues.js';
import { toUser } from '../sockets/hub.js';
import { presentNotifications } from './present.js';
const VERB: Record<AppNotification['type'], string> = {
  like: 'liked your post', comment: 'commented on your post', reply: 'replied to your comment', mention: 'mentioned you', follow: 'started following you',
  follow_request: 'asked to follow you', follow_accepted: 'accepted your follow request', repost: 'reposted your post', quote: 'quoted your post', system: '', remix: 'remixed your meme', battle: 'has news about a meme battle', community: 'has community news', subscribe: 'subscribed to you',
};
/** `once` keeps repeat actions, such as liking and unliking, from sending more than one notification. */
export async function notify(n: { userId: string; actorId?: string; type: AppNotification['type']; postId?: string; text?: string; once?: string }) {
  if (n.userId === n.actorId) return;
  try {
    if (n.actorId && ((await Block.exists({ $or: [{ from: n.userId, to: n.actorId }, { from: n.actorId, to: n.userId }] })) || (await Mute.exists({ from: n.userId, to: n.actorId })))) return;
    const row = await Notification.create({ userId: n.userId, actorId: n.actorId ?? null, type: n.type, postId: n.postId ?? null, text: n.text?.slice(0, 140) ?? null, ...(n.once ? { dedupeKey: `${n.type}:${n.once}` } : {}) });
    const [dto] = await presentNotifications([row.toObject()]);
    toUser(n.userId, 'notification:new', dto!);
    if (env.EXPO_PUSH_ENABLED && (await Profile.exists({ _id: n.userId, 'privacy.pushEnabled': true })))
      await enqueuePush({ userId: n.userId, title: dto!.actor?.displayName ?? 'VYBEX', body: n.type === 'system' ? n.text ?? '' : VERB[n.type], data: { postId: n.postId, type: n.type } });
  } catch (e) { if (!isDuplicate(e)) logger.error({ err: e }, 'notification failed'); }
}
