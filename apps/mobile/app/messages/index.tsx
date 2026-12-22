import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { BellOff, MessageCircle, SquarePen, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { Conversation, Page } from '@vybex/shared';
import { Avatar, Empty, Failed, Header, IconButton, Skeleton, Tabs } from '@/components/ui';
import { useRefresh } from '@/features/posts/PostList';
import { api, qs } from '@/services/api';
import { flat } from '@/services/cache';
import { useSession } from '@/store/session';
import { useTheme } from '@/theme/theme';
import { ago } from '@/utils/format';
type Box = 'inbox' | 'requests' | 'archived';
export const useConversations = (box: Box) => useInfiniteQuery({ queryKey: ['conversations', box], initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Conversation>>(`/conversations${qs({ box, cursor: pageParam })}`), getNextPageParam: (p) => p.nextCursor });
function Item({ c: x }: { c: Conversation }) {
  const { c } = useTheme(), me = useSession((s) => s.me), other = x.members.find((m) => m.id !== me?.id), l = x.lastMessage, mine = l?.sender.id === me?.id, unread = x.unread > 0 && !x.muted;
  const text = !l ? 'Say hello' : l.deleted ? 'Message deleted' : `${mine ? 'You: ' : x.type === 'group' ? `${l.sender.displayName.split(' ')[0]}: ` : ''}${l.text || 'Shared a post'}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${x.title}. ${text}${x.unread ? `. ${x.unread} unread` : ''}`} onPress={() => router.push({ pathname: '/messages/[id]', params: { id: x.id } })} className="flex-row items-center gap-3.5 px-4 py-3 active:bg-card"><View>{x.type === 'group' ? <View className="h-[54px] w-[54px] items-center justify-center rounded-[19px] bg-card"><UsersRound size={24} color={c.cyan} /></View> : <Avatar user={other ?? null} size={54} />}{x.type === 'direct' && other?.online && <View accessibilityLabel="Online" className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-[3px] border-bg bg-good" />}</View><View className="flex-1 gap-0.5"><View className="flex-row items-center gap-1.5"><Text numberOfLines={1} className="shrink font-bold text-base text-text">{x.title}</Text>{x.muted && <BellOff size={13} color={c.muted} />}</View><Text numberOfLines={1} className={`text-[15px] ${unread ? 'font-semi text-text' : 'font-sans text-muted'}`}>{text}</Text></View><View className="items-end gap-1.5"><Text className="font-sans text-[13px] text-muted">{ago(x.updatedAt)}</Text>{x.unread > 0 && <View className={`min-w-[22px] items-center rounded-full px-1.5 py-0.5 ${x.muted ? 'bg-card' : 'bg-violet'}`}><Text className={`font-bold text-xs ${x.muted ? 'text-muted' : 'text-white'}`}>{x.unread > 99 ? '99+' : x.unread}</Text></View>}</View></Pressable>;
}
export default function Messages() {
  const [box, setBox] = useState<Box>('inbox'), q = useConversations(box), requests = useConversations('requests'), n = flat(requests.data).length, refresh = useRefresh(q.refetch);
  const T = { inbox: ['No chats yet', 'Find someone and say hello.'], requests: ['No requests', 'Messages from people you do not follow arrive here first.'], archived: ['Nothing archived', 'Archived chats move here and stay out of your inbox.'] }[box];
  return <View className="flex-1 bg-bg"><Header title="Messages" right={<IconButton icon={SquarePen} label="New message" onPress={() => router.push('/messages/new')} />} /><View className="border-b border-line"><Tabs<Box> items={[{ key: 'inbox', label: 'Chats' }, { key: 'requests', label: n ? `Requests (${n})` : 'Requests' }, { key: 'archived', label: 'Archived' }]} value={box} onChange={setBox} /></View>
    <FlatList data={flat(q.data)} keyExtractor={(x) => x.id} renderItem={({ item }) => <Item c={item} />} refreshControl={refresh} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }} ListEmptyComponent={q.isPending ? <View className="gap-5 p-4">{[0, 1, 2, 3].map((i) => <View key={i} className="flex-row items-center gap-3"><Skeleton className="h-[54px] w-[54px] rounded-[19px]" /><Skeleton className="h-10 w-56 rounded-xl" /></View>)}</View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={MessageCircle} title={T![0]!} text={T![1]!} action={box === 'inbox' ? { label: 'New message', onPress: () => router.push('/messages/new') } : undefined} />} /></View>;
}
