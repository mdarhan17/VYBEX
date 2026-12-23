import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { ListVideo, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Playlist, Post } from '@vybex/shared';
import { Confirm, Empty, Failed, Header, IconButton, PostSkeleton } from '@/components/ui';
import { VideoRow } from '@/features/posts/VideoRow';
import { api, errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
import { count } from '@/utils/format';
import { goBack } from '@/utils/nav';
export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), [del, setDel] = useState(false), q = useQuery({ queryKey: ['playlists', 'one', id], queryFn: () => api.get<{ playlist: Playlist; items: Post[] }>(`/playlists/${id}`) }), p = q.data?.playlist, act = async (f: () => Promise<unknown>, back?: boolean) => { try { await f(); if (back) goBack(); void queryClient.invalidateQueries({ queryKey: ['playlists'] }); } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title={p?.title ?? 'Playlist'} right={p?.isMine && <IconButton icon={Trash2} size={20} label="Delete playlist" onPress={() => setDel(true)} />} />{q.isPending ? <PostSkeleton /> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <ScrollView contentContainerStyle={{ paddingBottom: 40 }}><Text className="px-4 pb-2 font-sans text-sm text-muted">{count(p!.items, 'video')} by {p!.owner.displayName}{p!.isPublic ? '' : ', private'}</Text>{q.data.items.map((v) => <VideoRow key={v.id} post={v} right={p!.isMine && <IconButton icon={X} size={18} label="Remove from playlist" onPress={() => void act(() => api.del(`/playlists/${id}/items/${v.id}`))} />} />)}{!q.data.items.length && <Empty icon={ListVideo} title="Nothing here yet" text="Open the menu on a video and choose Add to playlist." />}</ScrollView>}<Confirm open={del} onClose={() => setDel(false)} title="Delete this playlist?" text="The videos themselves stay." action="Delete playlist" onConfirm={() => void act(() => api.del(`/playlists/${id}`), true)} /></View>;
}
