import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import type { Page, Post } from '@vybex/shared';
import { ApiError } from './api';
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (n, e) => n < 2 && (!(e instanceof ApiError) || e.offline || e.status >= 500) }, mutations: { retry: false } } });
type Pages = InfiniteData<Page<Post>>;
const walk = (p: Post, id: string, f: (p: Post) => Post | null): Post | null => { if (p.id === id) return f(p); if (p.quoteOf?.id === id) { const q = f(p.quoteOf); return { ...p, quoteOf: q, quoteUnavailable: !q }; } return p; };
/** Applies a change to a post everywhere it is shown. Return null to remove it. Every post list uses a key that starts with "posts". */
export function patchPost(id: string, f: (p: Post) => Post | null) {
  queryClient.setQueriesData<Pages>({ queryKey: ['posts'] }, (d) => d && { ...d, pages: d.pages.map((pg) => ({ ...pg, items: pg.items.flatMap((p) => { const n = walk(p, id, f); return n ? [n] : []; }) })) });
  queryClient.setQueriesData<Post>({ queryKey: ['post', id] }, (p) => (p ? f(p) ?? undefined : p));
  queryClient.setQueryData<{ post: Post | null }>(['meme-of-day'], (d) => (d?.post?.id === id ? { post: f(d.post) } : d));
}
export function patchAuthor(authorId: string, f: (p: Post) => Post | null) {
  queryClient.setQueriesData<Pages>({ queryKey: ['posts'] }, (d) => d && { ...d, pages: d.pages.map((pg) => ({ ...pg, items: pg.items.flatMap((p) => { const n = p.author.id === authorId ? f(p) : p; return n ? [n] : []; }) })) });
}
export const flat = <T extends { id: string }>(d: InfiniteData<Page<T>> | undefined): T[] => { const seen = new Set<string>(); return d?.pages.flatMap((p) => p.items).filter((x) => !seen.has(x.id) && seen.add(x.id)) ?? []; };
