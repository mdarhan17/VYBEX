import { FlashList } from '@shopify/flash-list';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Image } from 'expo-image';
import { Bookmark, Clapperboard, Ellipsis, Gauge, Heart, MessageCircle, Play, Send, Volume2, VolumeX } from 'lucide-react-native';
import { memo, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Post } from '@vybex/shared';
import { Avatar, Button, Empty, Failed, Name, Sheet, Skeleton } from '@/components/ui';
import { setFollow, toggleLike, toggleSave, viewed } from '@/features/posts/actions';
import { Comments } from '@/features/posts/Comments';
import { Action, DoubleTapLike, openUser } from '@/features/posts/PostCard';
import { type MenuKind, PostMenu } from '@/features/posts/PostMenu';
import { usePosts } from '@/features/posts/PostList';
import { RichText } from '@/features/posts/RichText';
import { mediaUrl } from '@/services/api';
import { flat } from '@/services/cache';
import { usePrefs, useUi } from '@/store/ui';
import { ThemeScope } from '@/theme/theme';
const SPEEDS = [0.5, 1, 1.5, 2];
function Player({ post, active, paused, muted, speed }: { post: Post; active: boolean; paused: boolean; muted: boolean; speed: number }) {
  const m = post.media[0]!, player = useVideoPlayer(mediaUrl(m.url) ?? null, (p) => { p.loop = true; p.muted = muted; });
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => { player.playbackRate = speed; }, [player, speed]);
  useEffect(() => { if (active && !paused) player.play(); else { player.pause(); if (!active) player.currentTime = 0; } }, [player, active, paused]);
  return <VideoView player={player} style={{ flex: 1 }} contentFit={m.width / m.height > 0.7 ? 'contain' : 'cover'} nativeControls={false} />;
}
const Short = memo(function Short({ post, h, active, near, screenOn, onComments, onMore }: { post: Post; h: number; active: boolean; near: boolean; screenOn: boolean; onComments: () => void; onMore: (k: MenuKind) => void }) {
  const [paused, setPaused] = useState(false), [speed, setSpeed] = useState(1), muted = usePrefs((s) => s.muted), setPref = usePrefs((s) => s.set), a = post.author, thumb = mediaUrl(post.media[0]?.thumbUrl);
  useEffect(() => { if (!active) { setPaused(false); return; } const t = setTimeout(() => { if (!post.viewer.isAuthor) viewed(post.id); }, 1500); return () => clearTimeout(t); }, [active, post.id, post.viewer.isAuthor]);
  return (
    <View style={{ height: h }} className="bg-black">
      <DoubleTapLike post={post} onSingle={() => setPaused((p) => !p)}><View style={{ height: h }}><Image source={thumb} style={{ position: 'absolute', inset: 0 }} contentFit={(post.media[0]?.width ?? 9) / (post.media[0]?.height ?? 16) > 0.7 ? 'contain' : 'cover'} />{near && <Player post={post} active={active && screenOn} paused={paused} muted={muted} speed={speed} />}{paused && active && <View className="absolute inset-0 items-center justify-center" pointerEvents="none"><Play size={70} color="#fff" fill="#fff" opacity={0.85} /></View>}</View></DoubleTapLike>
      <LinearGradient colors={['transparent', 'rgba(0,0,0,.75)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 300, pointerEvents: 'none' }} />
      <View className="absolute right-1.5 items-center" style={{ bottom: 106 }}>
        <Action big tint="#fff" icon={Heart} color="#FF4D94" on={post.viewer.liked} n={post.counts.likes} label="Like" onPress={() => toggleLike(post)} /><Action big tint="#fff" icon={MessageCircle} n={post.counts.comments} label="Comments" onPress={onComments} /><Action big tint="#fff" color="#fff" icon={Bookmark} on={post.viewer.bookmarked} label="Save" onPress={() => toggleSave(post)} /><Action big tint="#fff" icon={Send} label="Share" onPress={() => onMore('send')} /><Action big tint="#fff" icon={Ellipsis} label="More options" onPress={() => onMore('more')} />
      </View>
      <View className="absolute left-4 right-20 gap-2.5" style={{ bottom: 104 }}>
        <View className="flex-row items-center gap-2.5"><Pressable accessibilityRole="link" onPress={() => openUser(a.username)} className="shrink flex-row items-center gap-2.5"><Avatar user={a} size={38} /><Name user={a} /></Pressable>{!post.viewer.isAuthor && post.viewer.followState === 'none' && <Button small kind="light" label="Follow" onPress={() => void setFollow(a.id, true)} />}</View>
        {post.text ? <RichText light text={post.text} lines={3} className="text-[15px] leading-[21px]" /> : null}
        <View className="flex-row gap-2"><Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Turn sound off'} onPress={() => setPref({ muted: !muted })} className="h-9 w-11 items-center justify-center rounded-full bg-black/45">{muted ? <VolumeX size={17} color="#fff" /> : <Volume2 size={17} color="#fff" />}</Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Speed, ${speed} times`} onPress={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)} className="h-9 flex-row items-center gap-1.5 rounded-full bg-black/45 px-3"><Gauge size={16} color="#fff" /><Text className="font-bold text-[13px] text-white">{speed}x</Text></Pressable>{post.isDemo && <View className="h-9 justify-center rounded-full bg-black/45 px-3"><Text className="font-semi text-[13px] text-white">Demo</Text></View>}</View>
      </View>
    </View>
  );
});
export default function Shorts() {
  const q = usePosts(['feed', 'shorts'], '/feed/shorts'), items = flat(q.data).filter((p) => p.media[0]?.status === 'ready'), [h, setH] = useState(0), [at, setAt] = useState(0), [comments, setComments] = useState<string | null>(null), [more, setMore] = useState<{ id: string; kind: MenuKind } | null>(null), focused = useIsFocused(), [front, setFront] = useState(true);
  useEffect(() => { const s = AppState.addEventListener('change', (v) => setFront(v === 'active')); return () => s.remove(); }, []);
  const onView = useRef(({ viewableItems }: { viewableItems: { index: number | null }[] }) => { const i = viewableItems[0]?.index; if (typeof i === 'number') setAt(i); }).current;
  const find = (id: string | null) => items.find((p) => p.id === id), cp = find(comments), mp = find(more?.id ?? null);
  return (
    <ThemeScope force="dark"><View className="flex-1 bg-black" onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {h > 0 && (items.length ? <FlashList data={items} keyExtractor={(p) => p.id} extraData={[at, focused, front]} pagingEnabled showsVerticalScrollIndicator={false} drawDistance={h} onViewableItemsChanged={onView} viewabilityConfig={{ itemVisiblePercentThreshold: 70 }} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }}
        renderItem={({ item, index }) => <Short key={item.id} post={item} h={h} active={index === at} near={Math.abs(index - at) <= 1} screenOn={focused && front} onComments={() => setComments(item.id)} onMore={(kind) => setMore({ id: item.id, kind })} />} />
        : q.isPending ? <Skeleton className="h-full w-full" /> : <View className="flex-1 justify-center">{q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={Clapperboard} title="No Shorts yet" text="Upload a vertical video of up to 3 minutes." action={{ label: 'Create', onPress: () => useUi.getState().setCreateOpen(true) }} />}</View>)}
      <Sheet force="dark" tall open={Boolean(cp)} onClose={() => setComments(null)} title="Comments">{cp && <Comments post={cp} />}</Sheet>
      {mp && <PostMenu post={mp} kind={more?.kind ?? null} onClose={() => setMore((m) => m && { ...m, kind: null })} />}
    </View></ThemeScope>
  );
}
