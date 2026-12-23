import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Ban, Ellipsis, Flag, Link2, Lock, Menu, MessageCircle, NotebookPen, Pencil, Trophy, VolumeX } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Conversation, Profile } from '@vybex/shared';
import { Avatar, Button, Confirm, DemoTag, Empty, Failed, IconButton, Name, PostSkeleton, Row, Sheet, Tabs } from '@/components/ui';
import { api, errorText, mediaUrl } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast, useUi } from '@/store/ui';
import { compact } from '@/utils/format';
import { restrict, setFollow } from './actions';
import { useMediaWidth } from './MediaView';
import { PostList, usePosts } from './PostList';
import { ChannelBar } from './Playlists';
import { ReportSheet } from './ReportSheet';
type Tab = 'posts' | 'memes' | 'shorts' | 'videos' | 'thoughts' | 'saved';
export const useProfile = (u: string) => useQuery({ queryKey: ['profile', u], queryFn: () => api.get<Profile>(`/users/by-name/${encodeURIComponent(u)}`) });
export async function openChatWith(id: string) { try { const c = await api.post<Conversation>('/conversations', { memberIds: [id] }); queryClient.setQueryData(['conversation', c.id], c); router.push({ pathname: '/messages/[id]', params: { id: c.id } }); } catch (e) { toast(errorText(e), 'error'); } }
const Stat = ({ n, label, onPress }: { n: number; label: string; onPress?: () => void }) => <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} className="min-h-11 flex-row items-center gap-1.5"><Text className="font-bold text-base text-text">{compact(n)}</Text><Text className="font-sans text-[15px] text-muted">{label}</Text></Pressable>;
export function ProfileView({ username, back }: { username: string; back?: ReactNode }) {
  const top = useSafeAreaInsets().top, w = useMediaWidth(), pq = useProfile(username), p = pq.data, [tab, setTab] = useState<Tab>('posts'), [menu, setMenu] = useState(false), [report, setReport] = useState(false), [block, setBlock] = useState(false), [busy, setBusy] = useState(false);
  const visible = Boolean(p?.canView), saved = usePosts(['saved'], '/posts/bookmarks', {}, visible && tab === 'saved'), own = usePosts(['profile', username, tab], `/users/by-name/${encodeURIComponent(username)}/posts`, { tab }, visible && tab !== 'saved'), q = tab === 'saved' ? saved : own;
  if (pq.isPending) return <View className="flex-1 bg-bg" style={{ paddingTop: top }}>{back}<PostSkeleton /></View>;
  if (!p) return <View className="flex-1 bg-bg" style={{ paddingTop: top }}>{back}<Failed error={pq.error} retry={pq.refetch} /></View>;
  const follow = async () => { setBusy(true); await setFollow(p.id, p.followState === 'none'); await pq.refetch(); setBusy(false); };
  const follows = (dir: string) => (p.canView ? () => router.push({ pathname: '/user/follows', params: { username, dir } }) : undefined);
  const header = (
    <View style={{ width: w, alignSelf: 'center' }}>
      <View style={{ height: 150 + top }}>{p.coverUrl ? <Image source={mediaUrl(p.coverUrl)} style={{ flex: 1 }} contentFit="cover" /> : <LinearGradient colors={['#5B34D6', '#1E4FC2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />}<View className="absolute left-2 right-2 flex-row justify-between" style={{ top: top + 6 }}><View>{back}</View><View className="rounded-full bg-black/40">{p.isMe ? <IconButton icon={Menu} color="#fff" label="Settings" onPress={() => router.push('/settings')} /> : <IconButton icon={Ellipsis} color="#fff" label="More options" onPress={() => setMenu(true)} />}</View></View></View>
      <View className="px-4">
        <View className="-mt-12 flex-row items-end justify-between"><View className="rounded-[39px] bg-bg p-1.5"><Avatar user={p} size={96} /></View>
          <View className="mb-1 flex-row gap-2">{p.isMe ? <Button small kind="quiet" icon={Pencil} label="Edit profile" onPress={() => router.push('/settings/profile')} /> : p.isBlocked ? <Button small kind="quiet" label="Unblock" onPress={async () => { await restrict(p, 'block', false); await pq.refetch(); }} /> : <><Button small kind="quiet" icon={MessageCircle} label="Message" onPress={() => void openChatWith(p.id)} /><Button small kind={p.followState === 'none' ? 'primary' : 'quiet'} loading={busy} label={p.followState === 'following' ? 'Following' : p.followState === 'requested' ? 'Requested' : p.followsYou ? 'Follow back' : 'Follow'} onPress={follow} /></>}</View></View>
        <View className="mt-3 flex-row items-center gap-2"><Name user={p} className="text-[22px]" />{p.isPrivate && <Lock size={16} color="#A4A8B8" accessibilityLabel="Private account" />}{p.isDemo && <DemoTag />}</View>
        <Text className="font-sans text-[15px] text-muted">@{p.username}{p.followsYou ? '  follows you' : ''}</Text>
        {p.bio ? <Text className="mt-2.5 font-sans text-[15px] leading-[22px] text-text">{p.bio}</Text> : null}
        {p.links.map((l) => <Pressable key={l} accessibilityRole="link" onPress={() => void Linking.openURL(l)} className="mt-1.5 flex-row items-center gap-1.5"><Link2 size={15} color="#9F7BFF" /><Text numberOfLines={1} className="shrink font-semi text-sm text-link">{l.replace(/^https?:\/\//, '')}</Text></Pressable>)}
        <View className="mt-1.5 flex-row gap-5"><Stat n={p.counts.posts} label={p.counts.posts === 1 ? 'post' : 'posts'} /><Stat n={p.counts.followers} label={p.counts.followers === 1 ? 'follower' : 'followers'} onPress={follows('followers')} /><Stat n={p.counts.following} label="following" onPress={follows('following')} /></View><View className="flex-row flex-wrap items-center gap-x-5">{p.counts.subscribers > 0 && <Stat n={p.counts.subscribers} label={p.counts.subscribers === 1 ? 'subscriber' : 'subscribers'} />}{p.counts.wins > 0 && <View className="min-h-11 flex-row items-center gap-1.5"><Trophy size={16} color="#FFD34E" /><Text className="font-semi text-[15px] text-text">{p.counts.wins} battle {p.counts.wins === 1 ? 'win' : 'wins'}</Text></View>}</View>
      </View>
      {p.canView && <View className="border-b border-line"><Tabs<Tab> items={[{ key: 'posts', label: 'Posts' }, { key: 'memes', label: 'Memes' }, { key: 'shorts', label: 'Shorts' }, { key: 'videos', label: 'Videos' }, { key: 'thoughts', label: 'Thoughts' }, ...(p.isMe ? [{ key: 'saved' as const, label: 'Saved' }] : [])]} value={tab} onChange={setTab} /></View>}
      {p.canView && tab === 'videos' && <ChannelBar profile={p} onChange={() => void pq.refetch()} />}
    </View>
  );
  const name = p.isMe ? 'you' : p.displayName;
  return <View className="flex-1 bg-bg">
    {p.canView ? <PostList query={q} header={header} empty={<Empty icon={NotebookPen} title={tab === 'saved' ? 'Nothing saved yet' : `No ${tab} yet`} text={tab === 'saved' ? 'Tap the bookmark on a post to keep it here. Only you can see this.' : p.isMe ? 'What you post will show up here.' : `When ${name} posts, it will show up here.`} action={p.isMe && tab !== 'saved' ? { label: 'Create something', onPress: () => useUi.getState().setCreateOpen(true) } : undefined} />} /> : <>{header}<Empty icon={p.isBlocked ? Ban : Lock} title={p.isBlocked ? 'You blocked this account' : 'This account is private'} text={p.isBlocked ? 'Unblock it to see posts again.' : `Follow ${p.displayName} to see what they post.`} /></>}
    <Sheet open={menu} onClose={() => setMenu(false)}><Row icon={VolumeX} label={p.isMuted ? 'Unmute' : 'Mute'} hint="Muting hides their posts from your feeds" onPress={async () => { setMenu(false); await restrict(p, 'mute', !p.isMuted); await pq.refetch(); }} /><Row icon={Ban} danger label={p.isBlocked ? 'Unblock' : 'Block'} onPress={() => { setMenu(false); if (p.isBlocked) void restrict(p, 'block', false).then(() => pq.refetch()); else setBlock(true); }} /><Row icon={Flag} danger label="Report account" onPress={() => { setMenu(false); setReport(true); }} /></Sheet>
    <Confirm open={block} onClose={() => setBlock(false)} title={`Block ${p.displayName}?`} text="You will not see each other's posts or profiles, and neither of you can send messages. They are not told." action="Block" onConfirm={async () => { await restrict(p, 'block', true); await pq.refetch(); }} /><ReportSheet target={report ? { type: 'user', id: p.id } : null} onClose={() => setReport(false)} />
  </View>;
}
