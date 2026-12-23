import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import type { UserCard } from '@vybex/shared';
import { Avatar, Button, Empty, Failed, Header, Name, Skeleton } from '@/components/ui';
import { api, errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
type P = UserCard & { close: boolean };
export default function CloseFriends() {
  const q = useQuery({ queryKey: ['close-friends'], queryFn: () => api.get<{ items: P[] }>('/users/me/close-friends') });
  const set = async (p: P) => { const paint = (close: boolean) => queryClient.setQueryData<{ items: P[] }>(['close-friends'], (d) => d && { items: d.items.map((x) => (x.id === p.id ? { ...x, close } : x)) }); paint(!p.close); try { await (p.close ? api.del(`/users/me/close-friends/${p.id}`) : api.post(`/users/me/close-friends/${p.id}`)); } catch (e) { paint(p.close); toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title="Close friends" />{q.isPending ? <View className="p-5"><Skeleton className="h-12 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : q.data.items.length ? <ScrollView>{q.data.items.map((p) => <View key={p.id} className="flex-row items-center gap-3 px-5 py-2"><Avatar user={p} size={44} /><View className="flex-1"><Name user={p} /></View><Button small kind={p.close ? 'quiet' : 'primary'} label={p.close ? 'Remove' : 'Add'} onPress={() => void set(p)} /></View>)}</ScrollView> : <Empty icon={Star} title="No followers yet" text="Close friends are picked from your followers. They are not told." />}</View>;
}
