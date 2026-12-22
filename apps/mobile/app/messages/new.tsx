import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useDeferredValue, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { Conversation, Page } from '@vybex/shared';
import { type Person, PersonRow } from '@/components/PersonRow';
import { Button, Chip, Empty, Failed, Field, Header, Skeleton } from '@/components/ui';
import { api, errorText, qs } from '@/services/api';
import { queryClient } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
export default function NewMessage() {
  const me = useSession((s) => s.me)!, [find, setFind] = useState(''), term = useDeferredValue(find.trim()), [who, setWho] = useState<Person[]>([]), [title, setTitle] = useState(''), [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['pick', term], queryFn: () => api.get<Page<Person>>(term ? `/search${qs({ q: term, type: 'people' })}` : `/users/by-name/${me.username}/following?limit=50`) }), group = who.length > 1;
  const start = async () => { setBusy(true); try { const c = await api.post<Conversation>('/conversations', { memberIds: who.map((w) => w.id), ...(group ? { title: title.trim() } : {}) }); queryClient.setQueryData(['conversation', c.id], c); router.replace({ pathname: '/messages/[id]', params: { id: c.id } }); } catch (e) { toast(errorText(e), 'error'); setBusy(false); } };
  const list = q.data?.items.filter((p) => p.id !== me.id && !who.some((w) => w.id === p.id));
  return <View className="flex-1 bg-bg"><Header title="New message" right={<Button small className="mr-3" label={group ? 'Create group' : 'Chat'} loading={busy} disabled={!who.length || (group && !title.trim())} onPress={() => void start()} />} /><View className="gap-3 px-4 pb-3"><Field label="To" value={find} onChangeText={setFind} placeholder="Name or username" autoCapitalize="none" autoCorrect={false} autoFocus />{who.length > 0 && <View className="flex-row flex-wrap gap-2">{who.map((w) => <Chip key={w.id} active label={`${w.displayName}  ×`} onPress={() => setWho((a) => a.filter((x) => x.id !== w.id))} />)}</View>}{group && <Field label="Group name" value={title} onChangeText={setTitle} maxLength={60} />}</View>
    <ScrollView keyboardShouldPersistTaps="handled">{q.isPending ? <View className="px-4"><Skeleton className="h-12 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : list!.length ? list!.map((p) => <PersonRow key={p.id} person={p} onPress={() => { setWho((a) => [...a, p]); setFind(''); }} />) : <Empty icon={Search} title={term ? 'Nobody found' : 'Search for someone'} text={term ? 'Check the spelling, or try their username.' : 'People you follow show up here.'} />}</ScrollView></View>;
}
