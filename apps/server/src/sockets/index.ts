import type { Server as Http } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import { z } from 'zod';
import type { ClientToServer, ServerToClient } from '@vybex/shared';
import { env, isProd, list } from '../config/env.js';
import { logger } from '../config/logger.js';
import { pubsub } from '../config/redis.js';
import { userFromToken, type AuthUser } from '../middleware/auth.js';
import { Conversation, ConversationMember, Profile } from '../models/index.js';
import { markSeq } from '../services/chat.js';
import { loadViewer } from '../services/viewer.js';
import { presence, setIo } from './hub.js';

const id = z.string().regex(/^[0-9a-f]{24}$/i);
const typing = z.object({ conversationId: id, typing: z.boolean() }), delivered = z.object({ conversationId: id, seq: z.number().int().min(0) });
/** Pass no server to get a send-only instance for a separate worker process. */
export function createSockets(http?: Http) {
  const opts = { cors: { origin: isProd ? list(env.CORS_ORIGINS) : true }, maxHttpBufferSize: 64_000 };
  const io = http ? new Server<ClientToServer, ServerToClient, object, { user: AuthUser }>(http, opts) : new Server<ClientToServer, ServerToClient, object, { user: AuthUser }>(opts);
  const pub = pubsub(), sub = pubsub();
  io.adapter(createAdapter(pub, sub));
  setIo(io as never);
  io.use(async (s, next) => { try { s.data.user = await userFromToken(String(s.handshake.auth.token ?? '')); next(); } catch (e) { next(new Error((e as { code?: string }).code ?? 'unauthorized')); } });
  io.on('connection', async (s) => {
    const me = s.data.user;
    let beat: NodeJS.Timeout | undefined, shows = true, budget = 40;
    const refill = setInterval(() => { budget = 40; }, 10_000);
    s.on('typing', (p) => { const r = typing.safeParse(p); if (r.success && budget-- > 0 && s.rooms.has(`conv:${r.data.conversationId}`)) s.to(`conv:${r.data.conversationId}`).emit('typing', { ...r.data, userId: me.id }); });
    s.on('conversation:delivered', (p) => { const r = delivered.safeParse(p); if (r.success && budget-- > 0) markSeq(r.data.conversationId, me.id, r.data.seq, 'delivered').catch(() => undefined); });
    const announce = (online: boolean) => { if (shows) for (const room of rooms) s.to(room).emit('presence', { userId: me.id, online }); };
    let rooms: string[] = [];
    s.on('disconnect', async () => {
      clearInterval(beat); clearInterval(refill);
      try { if (!(await presence.remove(me.id, s.id))) announce(false); } catch (e) { logger.warn({ err: (e as Error).message }, 'presence cleanup failed'); }
    });
    try {
      s.join([`user:${me.id}`, `session:${me.sid}`]);
      const [members, v, p] = await Promise.all([ConversationMember.find({ userId: me.id, state: 'active' }, 'conversationId').sort({ activityAt: -1 }).limit(500).lean(), loadViewer(me.id), Profile.findById(me.id, 'privacy').lean()]);
      const direct = v.blocked.size ? await Conversation.find({ _id: { $in: members.map((m) => m.conversationId) }, type: 'direct' }, 'directKey').lean() : [];
      const cut = new Set(direct.filter((d) => d.directKey!.split(':').some((x) => v.blocked.has(x))).map((d) => String(d._id)));
      shows = p?.privacy?.showActivity !== false;
      rooms = members.map((m) => String(m.conversationId)).filter((c) => !cut.has(c)).map((c) => `conv:${c}`);
      if (!s.connected) return;
      s.join(rooms);
      await presence.touch(me.id, s.id);
      beat = setInterval(() => { presence.touch(me.id, s.id).catch(() => undefined); }, 30_000);
      if (!s.connected) { clearInterval(beat); await presence.remove(me.id, s.id); return; }
      announce(true);
    } catch (e) { logger.error({ err: e }, 'socket setup failed'); s.disconnect(true); }
  });
  return { io, close: async () => { setIo(null); await io.close(); pub.disconnect(); sub.disconnect(); } };
}
