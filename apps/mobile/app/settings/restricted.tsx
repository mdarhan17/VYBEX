import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';
import type { UserCard } from '@vybex/shared';
import { Avatar, Button, Empty, Failed, Header, Name, Skeleton } from '@/components/ui';
import { restrict } from '@/features/posts/actions';
import { api } from '@/services/api';
export default function Restricted() {
  const q = useQuery({ queryKey: ['restricted'], queryFn: () => api.get<{ blocked: UserCard[]; muted: UserCard[] }>('/users/me/restricted') }), part = (title: string, list: UserCard[], what: 'block' | 'mute', undo: string) => list.length > 0 && <View><Text accessibilityRole="header" className="px-5 pb-1 pt-4 font-bold text-base text-text">{title}</Text>{list.map((u) => <View key={u.id} className="flex-row items-center gap-3 px-5 py-2"><Avatar user={u} size={44} /><View className="flex-1"><Name user={u} /><Text className="font-sans text-sm text-muted">@{u.username}</Text></View><Button small kind="quiet" label={undo} onPress={() => void restrict(u, what, false)} /></View>)}</View>;
  return <View className="flex-1 bg-bg"><Header title="Blocked and muted" />{q.isPending ? <View className="p-5"><Skeleton className="h-12 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : q.data.blocked.length + q.data.muted.length ? <ScrollView>{part('Blocked', q.data.blocked, 'block', 'Unblock')}{part('Muted', q.data.muted, 'mute', 'Unmute')}</ScrollView> : <Empty icon={ShieldCheck} title="Nobody here" text="Accounts you block or mute are listed here, so you can undo it." />}</View>;
}
