import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Ellipsis, Lock, LogOut, PenLine, ScrollText, Trophy, UsersRound } from 'lucide-react-native';

import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Community, UserCard } from '@vybex/shared';
import { Avatar, Button, Confirm, Empty, Failed, Header, IconButton, Name, PostSkeleton, Row, Sheet } from '@/components/ui';
import { Badge } from '@/features/communities/CommunitiesTab';
import { useMediaWidth } from '@/features/posts/MediaView';
import { PostList, usePosts } from '@/features/posts/PostList';
import { api, errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
import { count } from '@/utils/format';
import { goBack } from '@/utils/nav';
export default function CommunityScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), w = useMediaWidth(), cq = useQuery({ queryKey: ['communities', slug], queryFn: () => api.get<Community>(`/communities/${slug}`) }), c = cq.data, inside = Boolean(c && (!c.isPrivate || c.role)), q = usePosts(['community', slug], `/communities/${slug}/posts`, {}, inside), [menu, setMenu] = useState(false), [rules, setRules] = useState(false), [board, setBoard] = useState(false), [leave, setLeave] = useState(false), [busy, setBusy] = useState(false);
  const top = useQuery({ queryKey: ['communities', slug, 'top'], enabled: board, queryFn: () => api.get<{ items: (UserCard & { likes: number; posts: number })[] }>(`/communities/${slug}/leaderboard`) });
  const join = async (on: boolean) => { setBusy(true); try { await (on ? api.post(`/communities/${slug}/join`) : api.del(`/communities/${slug}/join`)); await queryClient.invalidateQueries({ queryKey: ['communities'] }); void queryClient.invalidateQueries({ queryKey: ['posts'] }); if (!on && c?.role) goBack(); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  if (!c) return <View className="flex-1 bg-bg"><Header />{cq.isError ? <Failed error={cq.error} retry={cq.refetch} /> : <PostSkeleton />}</View>;
  const write = () => router.push({ pathname: '/create/post', params: { kind: 'text', community: c.id, communityName: c.name } }), people = () => router.push({ pathname: '/community/members', params: { slug } });
  const head = <View className="gap-3 border-b border-line px-4 pb-4" style={{ width: w, alignSelf: 'center' }}><View className="flex-row items-center gap-4"><Badge c={c} size={72} /><View className="flex-1"><Text accessibilityRole="header" className="font-black text-2xl leading-8 tracking-tight text-text">{c.name}</Text><Text className="font-sans text-sm text-muted">{count(c.members, 'member')}, {count(c.posts, 'post')}{c.isPrivate ? ', private' : ''}</Text></View></View>{c.description ? <Text className="font-sans text-[15px] leading-[22px] text-text">{c.description}</Text> : null}<View className="flex-row gap-2">{c.role ? <Button small icon={PenLine} label="Write a post" onPress={write} /> : <Button small loading={busy} disabled={c.requested} label={c.requested ? 'Waiting for approval' : c.isPrivate ? 'Ask to join' : 'Join'} onPress={() => void join(true)} />}<Button small kind="quiet" icon={ScrollText} label="Rules" onPress={() => setRules(true)} /></View></View>;
  return <View className="flex-1 bg-bg"><Header right={<IconButton icon={Ellipsis} label="Community options" onPress={() => setMenu(true)} />} />
    {inside ? <PostList query={q} header={head} bottom={60} empty={<Empty icon={PenLine} title="No posts yet" text={c.role ? 'Write the first one.' : 'Join to write the first one.'} action={c.role ? { label: 'Write a post', onPress: write } : undefined} />} /> : <>{head}<Empty icon={Lock} title="This community is private" text="Posts and members are visible once a moderator lets you in." /></>}
    <Sheet open={menu} onClose={() => setMenu(false)}>{inside && <><Row icon={UsersRound} label={c.role && c.role !== 'member' ? 'Members and requests' : 'Members'} onPress={() => { setMenu(false); people(); }} /><Row icon={Trophy} label="Leaderboard" hint="Most likes in the last 30 days" onPress={() => { setMenu(false); setBoard(true); }} /></>}{c.role && <><Row icon={PenLine} label="Post a photo here" onPress={() => { setMenu(false); router.push({ pathname: '/create/post', params: { kind: 'image', community: c.id, communityName: c.name } }); }} /><Row icon={LogOut} danger label="Leave community" onPress={() => { setMenu(false); setLeave(true); }} /></>}{!inside && !c.role && <Row icon={ScrollText} label="Rules" onPress={() => { setMenu(false); setRules(true); }} />}</Sheet>
    <Sheet open={rules} onClose={() => setRules(false)} title="Rules"><ScrollView contentContainerClassName="gap-3 px-5 pb-4 pt-2">{c.rules.length ? c.rules.map((r, i) => <Text key={i} className="font-sans text-base leading-6 text-text">{i + 1}. {r}</Text>) : <Text className="text-center font-sans text-[15px] text-muted">This community has no rules of its own. The VYBEX rules still apply.</Text>}</ScrollView></Sheet>
    <Sheet open={board} onClose={() => setBoard(false)} title="Leaderboard"><ScrollView>{top.data?.items.map((u, i) => <View key={u.id} className="flex-row items-center gap-3 px-5 py-2"><Text className="w-6 text-center font-black text-base text-muted">{i + 1}</Text><Avatar user={u} size={42} /><View className="flex-1"><Name user={u} /><Text className="font-sans text-sm text-muted">{count(u.likes, 'like')}, {count(u.posts, 'post')}</Text></View></View>)}{top.data?.items.length === 0 && <Text className="p-8 text-center font-sans text-[15px] text-muted">Nobody has posted in the last 30 days</Text>}</ScrollView></Sheet>
    <Confirm open={leave} onClose={() => setLeave(false)} title="Leave this community?" text={c.role === 'owner' ? (c.members > 1 ? 'A moderator or the longest member becomes the owner.' : 'You are the last member, so the community and its posts will be deleted.') : c.isPrivate ? 'You will need approval to come back.' : 'You can join again at any time.'} action="Leave" onConfirm={() => void join(false)} />
  </View>;
}
