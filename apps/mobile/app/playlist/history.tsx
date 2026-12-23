import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import type { Post } from '@vybex/shared';
import { Button, Empty, Failed, Header, PostSkeleton } from '@/components/ui';
import { VideoRow } from '@/features/posts/VideoRow';
import { api, errorText } from '@/services/api';
import { toast } from '@/store/ui';
export default function WatchHistory() {
  const q = useQuery({ queryKey: ['history'], queryFn: () => api.get<{ items: { id: string; post: Post; positionMs: number }[] }>('/playlists/history') });
  return <View className="flex-1 bg-bg"><Header title="Watch history" right={q.data?.items.length ? <Button small kind="quiet" className="mr-3" label="Clear all" onPress={async () => { try { await api.del('/playlists/history'); void q.refetch(); } catch (e) { toast(errorText(e), 'error'); } }} /> : null} />{q.isPending ? <PostSkeleton /> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : q.data.items.length ? <ScrollView>{q.data.items.map((x) => <VideoRow key={x.id} post={x.post} positionMs={x.positionMs} />)}</ScrollView> : <Empty icon={History} title="Nothing watched yet" text="Long videos you watch show up here, and continue where you stopped. Only you can see this." />}</View>;
}
