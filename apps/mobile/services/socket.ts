import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, ServerToClient } from '@vybex/shared';
import { useOutbox } from '@/store/outbox';
import { useSession } from '@/store/session';
import { accessToken, API, refreshTokens } from './api';
import { queryClient } from './cache';
import { catchUp, putConversation, putMessage } from './messages';
let socket: Socket<ServerToClient, ClientToServer> | null = null;
export const getSocket = () => socket;
type TypingFn = (userId: string, typing: boolean) => void;
const typing = new Map<string, Set<TypingFn>>();
export function onTyping(id: string, f: TypingFn) { const s = typing.get(id) ?? new Set(); s.add(f); typing.set(id, s); return () => { s.delete(f); }; }
/** The chat on screen. New messages there do not count as unread. */
export const openChat: { id: string | null } = { id: null };

export function connectSocket() {
  const s: Socket<ServerToClient, ClientToServer> = io(API, { transports: ['websocket'], auth: (cb) => cb({ token: accessToken() }), reconnectionDelayMax: 8000 });
  socket = s;
  const refreshBadges = () => { void queryClient.invalidateQueries({ queryKey: ['unread-chats'] }); void queryClient.invalidateQueries({ queryKey: ['conversations'] }); };
  s.on('connect', () => { void catchUp().catch(() => undefined); void useOutbox.getState().flush(); refreshBadges(); });
  s.on('connect_error', async (e) => {
    // Socket.IO stops trying after a refusal, so get a fresh token and connect again.
    if (['token_expired', 'unauthorized', 'session_revoked'].includes(e.message)) { try { await refreshTokens(); if (socket === s) s.connect(); } catch { /* signed out, or retried when the app is opened */ } }
  });
  s.on('message:new', (m) => {
    const mine = m.sender.id === useSession.getState().me?.id;
    putMessage(m);
    if (!mine) s.emit('conversation:delivered', { conversationId: m.conversationId, seq: m.seq });
    putConversation(m.conversationId, (c) => ({ ...c, lastMessage: m, unread: mine || openChat.id === c.id ? c.unread : c.unread + 1 }));
    refreshBadges();
  });
  s.on('message:updated', (m) => { putMessage(m); putConversation(m.conversationId, (c) => (c.lastMessage?.id === m.id ? { ...c, lastMessage: m } : c)); });
  s.on('conversation:updated', ({ conversationId }) => { void queryClient.invalidateQueries({ queryKey: ['conversation', conversationId] }); refreshBadges(); });
  s.on('receipt', (r) => putConversation(r.conversationId, (c) => ({ ...c, members: c.members.map((m) => (m.id === r.userId ? { ...m, lastReadSeq: r.lastReadSeq, lastDeliveredSeq: r.lastDeliveredSeq } : m)) })));
  s.on('typing', (t) => typing.get(t.conversationId)?.forEach((f) => f(t.userId, t.typing)));
  s.on('presence', (p) => { for (const q of queryClient.getQueryCache().findAll({ queryKey: ['conversation'] })) putConversation(String(q.queryKey[1]), (c) => ({ ...c, members: c.members.map((m) => (m.id === p.userId ? { ...m, online: p.online } : m)) })); void queryClient.invalidateQueries({ queryKey: ['conversations'] }); });
  s.on('notification:new', () => { void queryClient.invalidateQueries({ queryKey: ['notifications'] }); void queryClient.invalidateQueries({ queryKey: ['unread-notifications'] }); });
  s.on('media:status', (m) => { void queryClient.invalidateQueries({ queryKey: ['posts'] }); void queryClient.invalidateQueries({ queryKey: ['stories'] }); if (m.status === 'failed') void queryClient.invalidateQueries({ queryKey: ['post'] }); });
  const app = AppState.addEventListener('change', (st) => { if (st === 'active') { if (!s.connected) s.connect(); void useOutbox.getState().flush(); } });
  return () => { app.remove(); s.removeAllListeners(); s.disconnect(); if (socket === s) socket = null; };
}
