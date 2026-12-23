import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Message } from '@vybex/shared';
import { api, ApiError, type LocalFile, type Purpose, upload } from '@/services/api';
import { putMessage } from '@/services/messages';
export interface Pending { clientId: string; conversationId: string; text: string; replyToId?: string; replyPreview?: string; sharedPostId?: string; photo?: LocalFile; purpose?: Purpose; snap?: boolean; mediaId?: string; createdAt: string; error: string | null }
interface S { items: Pending[]; add: (p: Omit<Pending, 'createdAt' | 'error'>) => void; retry: (id: string) => void; remove: (id: string) => void; clear: () => void; flush: () => Promise<void> }
let running = false, tries = 0, timer: ReturnType<typeof setTimeout> | undefined;
/** Waits 2, 4, 8 and then up to 30 seconds between attempts. */
const later = (f: () => void) => { clearTimeout(timer); timer = setTimeout(f, Math.min(30_000, 2000 * 2 ** tries++)); };
/** Messages wait here until the server has them, also across app restarts. The clientId makes sending twice harmless. */
export const useOutbox = create<S>()(persist((set, get) => ({
  items: [],
  add: (p) => { set((s) => ({ items: [...s.items, { ...p, createdAt: new Date().toISOString(), error: null }] })); void get().flush(); },
  retry: (id) => { set((s) => ({ items: s.items.map((i) => (i.clientId === id ? { ...i, error: null } : i)) })); void get().flush(); },
  remove: (id) => set((s) => ({ items: s.items.filter((i) => i.clientId !== id) })),
  clear: () => { clearTimeout(timer); set({ items: [] }); },
  flush: async () => {
    if (running) return; running = true;
    try {
      for (let next = get().items.find((i) => !i.error); next; next = get().items.find((i) => !i.error)) {
        let p = next;
        try {
          // Remember the uploaded file, so a failed send does not upload it twice.
          if (p.photo && !p.mediaId) { const m = await upload(p.photo, undefined, p.purpose ?? 'chat'); p = { ...p, mediaId: m.id }; const saved = p; set((s) => ({ items: s.items.map((i) => (i.clientId === saved.clientId ? saved : i)) })); }
          putMessage(await api.post<Message>(`/conversations/${p.conversationId}/messages`, { clientId: p.clientId, text: p.text, replyToId: p.replyToId, sharedPostId: p.sharedPostId, mediaId: p.mediaId, snap: p.snap })); get().remove(p.clientId); tries = 0; }
        catch (e) {
          // Offline, busy or signed out: keep it and try again later. Anything else is a real refusal.
          if (e instanceof ApiError && (e.offline || e.status >= 500 || e.status === 429 || e.status === 401)) { later(() => void get().flush()); break; }
          const error = e instanceof ApiError ? e.message : p.photo ? 'This file is no longer on this device. Send it again.' : 'Not sent', gone = e instanceof ApiError && e.code === 'media_missing';
          set((s) => ({ items: s.items.map((i) => (i.clientId === p.clientId ? { ...i, error, ...(gone ? { mediaId: undefined } : {}) } : i)) }));
        }
      }
    } finally { running = false; }
  },
}), { name: 'vybex-outbox', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ items: s.items }) }));
