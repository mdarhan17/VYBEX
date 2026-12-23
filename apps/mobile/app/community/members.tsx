import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Ellipsis, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { Community, Page, UserCard } from '@vybex/shared';
import { Avatar, Button, Empty, Failed, Header, IconButton, Name, Row, Sheet, Skeleton, Tabs } from '@/components/ui';
import { openUser } from '@/features/posts/PostCard';
import { api, errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
type M = UserCard & { role: 'owner' | 'moderator' | 'member' }; type State = 'active' | 'requested' | 'banned';
export default function Members() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), me = useSession((s) => s.me), c = useQuery({ queryKey: ['communities', slug], queryFn: () => api.get<Community>(`/communities/${slug}`) }).data, staff = c?.role === 'owner' || c?.role === 'moderator', [state, setState] = useState<State>('active'), [who, setWho] = useState<M | null>(null), q = useQuery({ queryKey: ['communities', slug, 'members', state], queryFn: () => api.get<Page<M>>(`/communities/${slug}/members?state=${state}&limit=50`) });
  const act = async (id: string, action: string) => { setWho(null); try { await api.post(`/communities/${slug}/members/${id}`, { action }); await queryClient.invalidateQueries({ queryKey: ['communities'] }); } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title="Members" />{staff && <View className="border-b border-line"><Tabs<State> items={[{ key: 'active', label: 'Members' }, { key: 'requested', label: 'Requests' }, { key: 'banned', label: 'Banned' }]} value={state} onChange={setState} /></View>}
    {q.isPending ? <View className="p-4"><Skeleton className="h-12 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : q.data.items.length ? <ScrollView>{q.data.items.map((m) => <View key={m.id} className="flex-row items-center gap-2 pr-2"><Pressable accessibilityRole="button" onPress={() => openUser(m.username)} className="flex-1 flex-row items-center gap-3 py-2 pl-4"><Avatar user={m} size={44} /><View className="flex-1"><Name user={m} /><Text className="font-sans text-sm text-muted">{m.role === 'member' ? `@${m.username}` : m.role === 'owner' ? 'Owner' : 'Moderator'}</Text></View></Pressable>{state === 'requested' ? <><Button small label="Approve" onPress={() => void act(m.id, 'approve')} /><Button small kind="quiet" label="Decline" onPress={() => void act(m.id, 'remove')} /></> : state === 'banned' ? <Button small kind="quiet" label="Lift ban" onPress={() => void act(m.id, 'unban')} /> : staff && m.id !== me?.id && m.role !== 'owner' && (m.role === 'member' || c?.role === 'owner') && <IconButton icon={Ellipsis} size={20} label={`Options for ${m.displayName}`} onPress={() => setWho(m)} />}</View>)}</ScrollView> : <Empty icon={UsersRound} title={state === 'requested' ? 'No requests' : state === 'banned' ? 'Nobody is banned' : 'No members'} text={state === 'requested' ? 'People who ask to join show up here.' : 'Nothing to do here.'} />}
    <Sheet open={Boolean(who)} onClose={() => setWho(null)} title={who?.displayName}>{who && c?.role === 'owner' && <Row label={who.role === 'moderator' ? 'Remove as moderator' : 'Make moderator'} onPress={() => void act(who.id, who.role === 'moderator' ? 'remove_moderator' : 'make_moderator')} />}{who && <><Row danger label="Remove from community" hint="They can join again" onPress={() => void act(who.id, 'remove')} /><Row danger label="Ban" hint="They cannot come back until you lift the ban" onPress={() => void act(who.id, 'ban')} /></>}</Sheet></View>;
}
