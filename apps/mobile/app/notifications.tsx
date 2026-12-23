import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useEffect } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { AppNotification, Page } from '@vybex/shared';
import type { Person } from '@/components/PersonRow';
import { LogoMark } from '@/components/Logo';
import { Avatar, Button, Empty, Failed, Header, PostSkeleton } from '@/components/ui';
import { openUser } from '@/features/posts/PostCard';
import { useRefresh } from '@/features/posts/PostList';
import { api, errorText, qs } from '@/services/api';
import { flat, queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
import { ago } from '@/utils/format';
const VERB: Record<AppNotification['type'], string> = { like: 'liked your post', comment: 'commented', reply: 'replied to you', mention: 'mentioned you', follow: 'started following you', follow_request: 'asked to follow you', follow_accepted: 'accepted your follow request', repost: 'reposted your post', quote: 'quoted your post', system: '', remix: 'remixed your meme', battle: '', community: '', subscribe: 'subscribed to your videos' };
export default function Notifications() {
  const q = useInfiniteQuery({ queryKey: ['notifications'], initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<AppNotification>>(`/notifications${qs({ cursor: pageParam, limit: 30 })}`), getNextPageParam: (p) => p.nextCursor }), rq = useQuery({ queryKey: ['follow-requests'], queryFn: () => api.get<{ items: Person[] }>('/users/me/follow-requests') }), refresh = useRefresh(() => Promise.all([q.refetch(), rq.refetch()]));
  useEffect(() => { if (q.isSuccess) void api.post('/notifications/read').then(() => queryClient.setQueryData(['unread-notifications'], { count: 0 })).catch(() => undefined); }, [q.isSuccess, q.dataUpdatedAt]);
  const answer = async (p: Person, yes: boolean) => { try { await (yes ? api.post(`/users/me/follow-requests/${p.id}`) : api.del(`/users/me/follow-requests/${p.id}`)); void rq.refetch(); void q.refetch(); void queryClient.invalidateQueries({ queryKey: ['profile'] }); } catch (e) { toast(errorText(e), 'error'); } };
  const open = (n: AppNotification) => { if (n.type === 'battle') router.push('/battle'); else if (n.postId) router.push({ pathname: '/post/[id]', params: { id: n.postId } }); else if (n.actor?.id) openUser(n.actor.username); };
  return <View className="flex-1 bg-bg"><Header title="Notifications" /><FlatList data={flat(q.data).filter((n) => n.type !== 'follow_request')} keyExtractor={(n) => n.id} refreshControl={refresh} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }}
    ListHeaderComponent={rq.data?.items.length ? <View className="border-b border-line pb-3"><Text accessibilityRole="header" className="px-4 pb-1 pt-2 font-bold text-base text-text">Follow requests</Text>{rq.data.items.map((p) => <View key={p.id} className="flex-row items-center gap-3 px-4 py-2"><Pressable className="flex-1 flex-row items-center gap-3" onPress={() => openUser(p.username)}><Avatar user={p} size={44} /><Text numberOfLines={1} className="shrink font-bold text-[15px] text-text">{p.displayName}</Text></Pressable><Button small label="Accept" onPress={() => void answer(p, true)} /><Button small kind="quiet" label="Decline" onPress={() => void answer(p, false)} /></View>)}</View> : undefined}
    renderItem={({ item: n }) => <Pressable accessibilityRole="button" onPress={() => open(n)} className="flex-row items-start gap-3.5 px-4 py-3 active:bg-card">{n.actor ? <Avatar user={n.actor} size={44} /> : <View className="h-11 w-11 items-center justify-center rounded-2xl bg-card"><LogoMark size={28} /></View>}<View className="flex-1 gap-0.5 pt-0.5"><Text className="font-sans text-[15px] leading-[21px] text-text">{n.actor && <Text className="font-bold">{n.actor.displayName} </Text>}{['system', 'battle', 'community'].includes(n.type) ? n.text : VERB[n.type]}<Text className="text-muted">  {ago(n.createdAt)}</Text></Text>{!['system', 'battle', 'community'].includes(n.type) && n.text ? <Text numberOfLines={2} className="font-sans text-sm leading-5 text-muted">{n.text}</Text> : null}</View>{!n.read && <View accessibilityLabel="New" className="mt-2.5 h-2.5 w-2.5 rounded-full bg-pink" />}</Pressable>}
    ListEmptyComponent={q.isPending ? <PostSkeleton /> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={Bell} title="Nothing new" text="Likes, comments and new followers show up here." />} /></View>;
}
