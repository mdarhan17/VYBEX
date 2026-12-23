import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Lock, MessagesSquare, Plus } from 'lucide-react-native';
import { useDeferredValue, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { Community } from '@vybex/shared';
import { Button, DemoTag, Empty, Failed, Field, Skeleton } from '@/components/ui';
import { useRefresh } from '@/features/posts/PostList';
import { api, qs } from '@/services/api';
import { count } from '@/utils/format';
const HUES = ['#6D3FE0', '#2563D9', '#D9307A', '#0E7C86', '#B4541A'];
export const Badge = ({ c, size = 52 }: { c: Community; size?: number }) => <View className="items-center justify-center" style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: HUES[[...c.slug].reduce((s, x) => s + x.charCodeAt(0), 0) % HUES.length] }}><Text className="font-black text-white" style={{ fontSize: size * 0.4 }}>{c.name.charAt(0).toUpperCase()}</Text></View>;
const Item = ({ c }: { c: Community }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/community/[slug]', params: { slug: c.slug } })} className="flex-row items-center gap-3.5 px-4 py-2.5 active:bg-card"><Badge c={c} /><View className="flex-1"><View className="flex-row items-center gap-1.5"><Text numberOfLines={1} className="shrink font-bold text-base text-text">{c.name}</Text>{c.isPrivate && <Lock size={13} color="#A4A8B8" accessibilityLabel="Private" />}{c.isDemo && <DemoTag />}</View><Text numberOfLines={1} className="font-sans text-sm text-muted">{count(c.members, 'member')}{c.description ? `. ${c.description}` : ''}</Text></View></Pressable>;
export function CommunitiesTab() {
  const [text, setText] = useState(''), term = useDeferredValue(text.trim()), q = useQuery({ queryKey: ['communities', 'list', term], queryFn: () => api.get<{ mine: Community[]; discover: Community[] }>(`/communities${qs({ q: term })}`) }), refresh = useRefresh(q.refetch);
  const part = (title: string, list: Community[]) => list.length > 0 && <View className="pt-3"><Text accessibilityRole="header" className="px-4 pb-1 font-bold text-lg text-text">{title}</Text>{list.map((c) => <Item key={c.id} c={c} />)}</View>;
  return <ScrollView refreshControl={refresh} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 120, width: '100%', maxWidth: 600, alignSelf: 'center' }}><View className="gap-3 px-4 pt-4"><Field label="Find a community" value={text} onChangeText={setText} autoCapitalize="none" /><Button small kind="quiet" icon={Plus} label="Create a community" className="self-start" onPress={() => router.push('/community/new')} /></View>{q.isPending ? <View className="gap-3 p-4"><Skeleton className="h-14 rounded-2xl" /><Skeleton className="h-14 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <>{part('Yours', q.data.mine)}{part(term ? 'Results' : 'Discover', q.data.discover)}{!q.data.mine.length && !q.data.discover.length && <Empty icon={MessagesSquare} title={term ? 'Nothing found' : 'No communities yet'} text={term ? 'Try another word, or start this community yourself.' : 'Start the first one.'} />}</>}</ScrollView>;
}
