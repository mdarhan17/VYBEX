import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { UsersRound } from 'lucide-react-native';
import { FlatList, View } from 'react-native';
import type { Page } from '@vybex/shared';
import { PersonRow, type Person } from '@/components/PersonRow';
import { Empty, Failed, Header, PostSkeleton } from '@/components/ui';
import { api, qs } from '@/services/api';
import { flat } from '@/services/cache';
export default function Follows() {
  const { username, dir } = useLocalSearchParams<{ username: string; dir: 'followers' | 'following' }>();
  const q = useInfiniteQuery({ queryKey: ['follows', username, dir], initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Person>>(`/users/by-name/${username}/${dir}${qs({ cursor: pageParam, limit: 40 })}`), getNextPageParam: (p) => p.nextCursor });
  return <View className="flex-1 bg-bg"><Header title={dir === 'followers' ? 'Followers' : 'Following'} /><FlatList data={flat(q.data)} keyExtractor={(p) => p.id} renderItem={({ item }) => <PersonRow person={item} />} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }} ListEmptyComponent={q.isPending ? <PostSkeleton /> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={UsersRound} title="Nobody yet" text={dir === 'followers' ? `No one follows @${username} yet.` : `@${username} does not follow anyone yet.`} />} /></View>;
}
