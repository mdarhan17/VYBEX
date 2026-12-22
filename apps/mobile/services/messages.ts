import type { InfiniteData } from '@tanstack/react-query';
import type { Conversation, Message, Page } from '@vybex/shared';
import { api } from './api';
import { queryClient } from './cache';
type Pages = InfiniteData<Page<Message>>;
export const messagesKey = (id: string) => ['messages', id];
/** Adds or replaces one message. Pages run newest first. */
export function putMessage(m: Message) {
  queryClient.setQueryData<Pages>(messagesKey(m.conversationId), (d) => {
    if (!d) return d;
    if (d.pages.some((p) => p.items.some((x) => x.id === m.id))) return { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === m.id ? m : x)) })) };
    const [first, ...rest] = d.pages; if (!first) return d;
    return { ...d, pages: [{ ...first, items: [m, ...first.items].sort((a, b) => b.seq - a.seq) }, ...rest] };
  });
}
export function putConversation(id: string, f: (c: Conversation) => Conversation) {
  queryClient.setQueryData<Conversation>(['conversation', id], (c) => (c ? f(c) : c));
  queryClient.setQueriesData<InfiniteData<Page<Conversation>>>({ queryKey: ['conversations'] }, (d) => d && { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((c) => (c.id === id ? f(c) : c)) })) });
}
/** Fetches what arrived while the app was offline, for every chat that is loaded. */
export async function catchUp() {
  for (const [key, d] of queryClient.getQueriesData<Pages>({ queryKey: ['messages'] })) {
    let last = d?.pages[0]?.items[0]?.seq; if (last === undefined) continue;
    for (;;) {
      const r: Page<Message> = await api.get<Page<Message>>(`/conversations/${String(key[1])}/messages?after=${last}&limit=100`);
      r.items.forEach(putMessage); if (!r.nextCursor) break; last = Number(r.nextCursor);
    }
  }
}
