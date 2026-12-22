import type { Server } from 'socket.io';
import type { ClientToServer, ServerToClient } from '@vybex/shared';
import { redis } from '../config/redis.js';
/** Lets services emit events without importing the socket server. Works across processes through the Redis adapter. */
type IO = Server<ClientToServer, ServerToClient>;
let io: IO | null = null;
export const setIo = (s: IO | null) => { io = s; };
export function toUser<E extends keyof ServerToClient>(userId: string, event: E, ...args: Parameters<ServerToClient[E]>) { io?.to(`user:${userId}`).emit(event, ...args); }
export function toConversation<E extends keyof ServerToClient>(id: string, event: E, ...args: Parameters<ServerToClient[E]>) { io?.to(`conv:${id}`).emit(event, ...args); }
export const joinConversation = (userId: string, id: string) => io?.in(`user:${userId}`).socketsJoin(`conv:${id}`);
export const leaveConversation = (userId: string, id: string) => io?.in(`user:${userId}`).socketsLeave(`conv:${id}`);
export const disconnectSession = (sid: string) => io?.in(`session:${sid}`).disconnectSockets(true);

const TTL = 75;
const now = () => Math.floor(Date.now() / 1000);
export const presence = {
  async touch(userId: string, socketId: string) { const k = `presence:${userId}`; await redis.multi().zadd(k, now() + TTL, socketId).expire(k, TTL * 2).exec(); },
  async remove(userId: string, socketId: string) { await redis.zrem(`presence:${userId}`, socketId); return this.isOnline(userId); },
  async isOnline(userId: string) { return (await redis.zcount(`presence:${userId}`, now(), '+inf')) > 0; },
  async many(ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const p = redis.pipeline(); ids.forEach((i) => p.zcount(`presence:${i}`, now(), '+inf'));
    const r = await p.exec(); return new Set(ids.filter((_, i) => Number(r?.[i]?.[1] ?? 0) > 0));
  },
};
