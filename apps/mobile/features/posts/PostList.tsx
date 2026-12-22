import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { type ReactElement, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import type { Page, Post } from '@vybex/shared';
import { Failed, PostSkeleton } from '@/components/ui';
import { api, qs } from '@/services/api';
import { flat } from '@/services/cache';
import { useTheme } from '@/theme/theme';
import { viewed } from './actions';
import { PostCard } from './PostCard';
export function usePosts(key: string[], path: string, params: Record<string, string | undefined> = {}, enabled = true) {
  return useInfiniteQuery({ queryKey: ['posts', ...key], enabled, initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Post>>(`${path}${qs({ ...params, cursor: pageParam })}`), getNextPageParam: (p) => p.nextCursor });
}
export type PostsQuery = ReturnType<typeof usePosts>;
export function useRefresh(refetch: () => Promise<unknown>) { const { c } = useTheme(), [on, setOn] = useState(false); const go = useCallback(async () => { setOn(true); try { await refetch(); } finally { setOn(false); } }, [refetch]); return <RefreshControl refreshing={on} onRefresh={go} tintColor={c.violet} colors={[c.violet]} progressBackgroundColor={c.card} />; }
export function PostList({ query, header, empty, bottom = 120 }: { query: PostsQuery; header?: ReactElement | null; empty: ReactElement; bottom?: number }) {
  const { c } = useTheme(), refresh = useRefresh(query.refetch), items = flat(query.data), seen = useRef(new Set<string>());
  const onSeen = useRef(({ viewableItems }: { viewableItems: { item: Post }[] }) => { for (const { item } of viewableItems) if (!seen.current.has(item.id)) { seen.current.add(item.id); if (!item.viewer.isAuthor) viewed(item.id); } }).current;
  return <FlashList data={items} keyExtractor={(p) => p.id} getItemType={(p) => p.kind} renderItem={({ item }) => <PostCard post={item} />} ListHeaderComponent={header} refreshControl={refresh}
    ListEmptyComponent={query.isPending ? <PostSkeleton /> : query.isError ? <Failed error={query.error} retry={query.refetch} /> : empty} ListFooterComponent={<View style={{ height: bottom }}>{query.isFetchingNextPage && <ActivityIndicator className="mt-6" color={c.violet} />}</View>}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching) void query.fetchNextPage(); }} onEndReachedThreshold={1.2} onViewableItemsChanged={onSeen} viewabilityConfig={{ itemVisiblePercentThreshold: 60, minimumViewTime: 800 }} showsVerticalScrollIndicator={false} />;
}
