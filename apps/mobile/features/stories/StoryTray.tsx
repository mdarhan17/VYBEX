import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { StoryGroup } from '@vybex/shared';
import { Avatar } from '@/components/ui';
import { api } from '@/services/api';
import { useSession } from '@/store/session';
export const useStories = () => useQuery({ queryKey: ['stories'], queryFn: () => api.get<{ items: StoryGroup[] }>('/stories'), refetchInterval: 120_000 });
/** The ring is the brand gradient while something is new, and a thin line once everything was seen. */
export function StoryTray() {
  const me = useSession((s) => s.me), q = useStories(), items = q.data?.items ?? [], mine = items.find((g) => g.isMe);
  const Ring = ({ g, children }: { g?: StoryGroup; children: ReactNode }) => <LinearGradient colors={g && !g.allSeen ? ['#FF4D94', '#8B5CF6', '#22D3EE'] : ['#3A3F52', '#3A3F52']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: g && !g.allSeen ? 3 : 1.5, borderRadius: 27 }}><View className="rounded-[25px] bg-bg p-[3px]">{children}</View></LinearGradient>;
  const open = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-4 px-4 pt-4"><View className="items-center gap-1.5"><Pressable accessibilityRole="button" accessibilityLabel={mine ? 'Your story' : 'Add a story'} onPress={() => (mine ? open(mine.user.id) : router.push('/create/story'))}><Ring g={mine ? { ...mine, allSeen: false } : undefined}><Avatar user={me} size={60} /></Ring></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Add to your story" hitSlop={8} onPress={() => router.push('/create/story')} className="absolute -right-1.5 top-11 h-7 w-7 items-center justify-center rounded-full border-[3px] border-bg bg-violet"><Plus size={14} color="#fff" strokeWidth={3} /></Pressable><Text className="font-semi text-xs text-text">You</Text></View>
    {items.filter((g) => !g.isMe).map((g) => <Pressable key={g.user.id} accessibilityRole="button" accessibilityLabel={`${g.user.displayName}'s story${g.allSeen ? ', seen' : ', new'}`} onPress={() => open(g.user.id)} className="items-center gap-1.5"><Ring g={g}><Avatar user={g.user} size={60} /></Ring><Text numberOfLines={1} className={`max-w-[72px] font-semi text-xs ${g.allSeen ? 'text-muted' : 'text-text'}`}>{g.user.displayName.split(' ')[0]}</Text></Pressable>)}</ScrollView>;
}
