import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronDown, Compass, MessageCircle, MessagesSquare, Search, Sparkles, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VYBE_MODES, type VybeMode } from '@vybex/shared';
import { LogoMark } from '@/components/Logo';
import { Empty, IconButton, Row, Sheet, Tabs } from '@/components/ui';
import { PostList, usePosts } from '@/features/posts/PostList';
import { api } from '@/services/api';
import { usePrefs, useUi } from '@/store/ui';
import { useTheme } from '@/theme/theme';
type Tab = 'for-you' | 'following' | 'trending' | 'videos' | 'discussions' | 'communities';
const TABS: { key: Tab; label: string }[] = [{ key: 'for-you', label: 'For you' }, { key: 'following', label: 'Following' }, { key: 'trending', label: 'Trending' }, { key: 'videos', label: 'Videos' }, { key: 'discussions', label: 'Discussions' }, { key: 'communities', label: 'Communities' }];
const useCount = (key: string, path: string) => useQuery({ queryKey: [key], queryFn: () => api.get<{ count: number }>(path), refetchInterval: 60_000 }).data?.count ?? 0;
export default function Home() {
  const { c } = useTheme(), top = useSafeAreaInsets().top, [tab, setTab] = useState<Tab>('for-you'), [modes, setModes] = useState(false), mode = usePrefs((s) => s.mode), setPref = usePrefs((s) => s.set);
  const chats = useCount('unread-chats', '/conversations/unread'), notes = useCount('unread-notifications', '/notifications/unread'), forYou = tab === 'for-you';
  const q = usePosts(['feed', tab, forYou ? mode : 'all'], '/feed', { tab, mode: forYou ? mode : undefined }, tab !== 'communities');
  const empty = tab === 'following' ? <Empty icon={UsersRound} title="Your people show up here" text="Follow a few accounts to fill this feed, newest first." action={{ label: 'Find people', onPress: () => router.push('/search') }} />
    : forYou && mode !== 'all' ? <Empty icon={Compass} title={`Nothing in ${VYBE_MODES[mode].label} yet`} text={mode === 'local' ? 'Set your country in your profile to see local posts.' : 'Try another mode, or post the first one.'} action={{ label: 'Show everything', onPress: () => setPref({ mode: 'all' }) }} />
      : <Empty icon={Compass} title="Quiet in here" text="Nothing has been posted yet. You could go first." action={{ label: 'Create something', onPress: () => useUi.getState().setCreateOpen(true) }} />;
  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: top }}>
      <View className="h-14 flex-row items-center pl-4 pr-1.5"><LogoMark size={34} /><View className="flex-1" /><IconButton icon={Search} label="Search" onPress={() => router.push('/search')} /><IconButton icon={Sparkles} label="VYBE AI" onPress={() => router.push('/ai')} /><IconButton icon={Bell} label="Notifications" badge={notes} onPress={() => router.push('/notifications')} /><IconButton icon={MessageCircle} label="Messages" badge={chats} onPress={() => router.push('/messages')} /></View>
      <View className="border-b border-line"><Tabs items={TABS} value={tab} onChange={setTab} /></View>
      {tab === 'communities' ? <Empty icon={MessagesSquare} title="Communities are not built yet" text="They are planned for phase 2. Until then, Discussions shows threads and polls from everyone." action={{ label: 'Go to Discussions', onPress: () => setTab('discussions') }} />
        : <PostList key={tab} query={q} empty={empty} header={forYou ? <Pressable accessibilityRole="button" accessibilityLabel={`Vybe mode, ${VYBE_MODES[mode].label}`} onPress={() => setModes(true)} className="mx-4 flex-row items-center gap-1.5 self-start pt-3.5"><Text className="font-sans text-sm text-muted">Vybe:</Text><Text className="font-bold text-sm text-text">{VYBE_MODES[mode].label}</Text><ChevronDown size={16} color={c.muted} /></Pressable> : null} />}
      <Sheet open={modes} onClose={() => setModes(false)} title="Change your Vybe">{(Object.keys(VYBE_MODES) as VybeMode[]).map((m) => <Row key={m} label={VYBE_MODES[m].label} hint={VYBE_MODES[m].hint} right={m === mode ? <View className="h-2.5 w-2.5 rounded-full bg-violet" /> : null} onPress={() => { setPref({ mode: m }); setModes(false); }} />)}</Sheet>
    </View>
  );
}
