import { useInfiniteQuery } from '@tanstack/react-query';
import type { Conversation, Page } from '@vybex/shared';
import { api, qs } from '@/services/api';
export type Box = 'inbox' | 'requests' | 'archived';
export const useConversations = (box: Box) => useInfiniteQuery({ queryKey: ['conversations', box], initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Conversation>>(`/conversations${qs({ box, cursor: pageParam })}`), getNextPageParam: (p) => p.nextCursor });
