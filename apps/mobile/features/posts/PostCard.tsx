import { router } from 'expo-router';
import { Bookmark, Ellipsis, GitFork, Heart, type LucideIcon, MessageCircle, Repeat2, Send, Sparkles } from 'lucide-react-native';
import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Post } from '@vybex/shared';
import { Avatar, DemoTag, IconButton, Name } from '@/components/ui';
import { useTheme } from '@/theme/theme';
import { ago, compact } from '@/utils/format';
import { setFollow, toggleLike, toggleSave } from './actions';
import { MediaView, useMediaWidth } from './MediaView';
import { type MenuKind, PostMenu } from './PostMenu';
import { Poll } from './Poll';
import { RichText } from './RichText';
const open = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
export const openUser = (username: string) => router.push({ pathname: '/user/[username]', params: { username } });
export function Action({ icon: Icon, n, label, on, color, onPress, tint, big }: { icon: LucideIcon; n?: number; label: string; on?: boolean; color?: string; onPress: () => void; tint?: string; big?: boolean }) {
  const { c } = useTheme(), s = useSharedValue(1), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (on) s.value = withSequence(withTiming(1.35, { duration: 90, reduceMotion: ReduceMotion.System }), withSpring(1, { damping: 7, stiffness: 260 })); }, [on, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] })), col = on ? color ?? c.violet : tint ?? c.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={n === undefined ? label : `${label}, ${n}`} accessibilityState={{ selected: Boolean(on) }} hitSlop={4} onPress={onPress} className={big ? 'min-h-14 min-w-12 items-center justify-center gap-1' : 'h-11 min-w-11 flex-row items-center justify-center gap-1.5 px-1.5'}><Animated.View style={st}><Icon size={big ? 30 : 22} color={col} fill={on && (Icon === Heart || Icon === Bookmark) ? col : 'none'} strokeWidth={2} /></Animated.View>{n !== undefined && (n > 0 || big) && <Text className="font-semi text-[13px]" style={{ color: tint ?? c.muted }}>{compact(n)}</Text>}</Pressable>;
}
/** Two quick taps like the post. A third tap does not undo it. */
export function DoubleTapLike({ post, onSingle, children }: { post: Post; onSingle?: () => void; children: React.ReactNode }) {
  const s = useSharedValue(0), latest = useRef(post); latest.current = post;
  const like = () => toggleLike(latest.current, true), single = () => onSingle?.();
  const two = Gesture.Tap().numberOfTaps(2).onEnd((_e, ok) => { if (!ok) return; s.value = withSequence(withSpring(1, { damping: 9, stiffness: 240 }), withDelay(260, withTiming(0, { duration: 160 }))); scheduleOnRN(like); });
  const one = Gesture.Tap().onEnd((_e, ok) => { if (ok) scheduleOnRN(single); });
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, s.value), transform: [{ scale: s.value }, { rotate: `${(1 - s.value) * -18}deg` }] }));
  return <GestureDetector gesture={onSingle ? Gesture.Exclusive(two, one) : two}><View collapsable={false}>{children}<Animated.View style={[{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }, st]}><Heart size={104} color="#FF4D94" fill="#FF4D94" /></Animated.View></View></GestureDetector>;
}
function QuoteBox({ post }: { post: Post }) {
  if (!post.quoteOf) return post.quoteUnavailable ? <View className="rounded-2xl border border-line p-4"><Text className="font-sans text-sm text-muted">The quoted post is not available.</Text></View> : null;
  const q = post.quoteOf;
  return <Pressable accessibilityRole="link" onPress={() => open(q.id)} className="overflow-hidden rounded-2xl border border-line active:bg-card"><View className="gap-1.5 p-3.5"><View className="flex-row items-center gap-2"><Avatar user={q.author} size={22} /><Name user={q.author} className="text-sm" /><Text className="font-sans text-[13px] text-muted">{ago(q.createdAt)}</Text></View>{q.text ? <Text numberOfLines={4} className="font-sans text-[15px] leading-[22px] text-text">{q.text}</Text> : null}</View></Pressable>;
}
export const PostCard = memo(function PostCard({ post, detail, onRemoved }: { post: Post; detail?: boolean; onRemoved?: () => void }) {
  const { c } = useTheme(), w = useMediaWidth(), [menu, setMenu] = useState<MenuKind>(null), a = post.author, long = post.kind === 'text' && post.text.length < 90 && !post.quoteOf;
  const Body = detail ? View : Pressable;
  return (
    <View className="border-b border-line pb-1.5 pt-4" style={{ width: w, alignSelf: 'center' }}>
      {post.repostedBy && <Pressable onPress={() => openUser(post.repostedBy!.username)} className="mb-2 flex-row items-center gap-2 px-4"><Repeat2 size={15} color={c.muted} /><Text className="font-semi text-[13px] text-muted">{post.repostedBy.displayName} reposted</Text></Pressable>}
      <View className="flex-row items-center gap-3 pl-4 pr-1.5">
        <Pressable accessibilityRole="link" accessibilityLabel={`${a.displayName}'s profile`} onPress={() => openUser(a.username)} className="flex-1 flex-row items-center gap-3"><Avatar user={a} /><View className="shrink"><View className="flex-row items-center gap-2"><Name user={a} />{post.isDemo && <DemoTag />}</View><Text numberOfLines={1} className="font-sans text-[13px] text-muted">@{a.username}  {ago(post.createdAt)}{post.editedAt ? '  edited' : ''}{post.visibility === 'followers' ? '  followers only' : ''}</Text></View></Pressable>
        {!post.viewer.isAuthor && post.viewer.followState === 'none' && <Pressable accessibilityRole="button" accessibilityLabel={`Follow ${a.displayName}`} hitSlop={8} onPress={() => void setFollow(a.id, true)} className="px-2 py-2"><Text className="font-bold text-sm text-link">Follow</Text></Pressable>}
        <IconButton icon={Ellipsis} size={20} color={c.muted} label="More options" onPress={() => setMenu('more')} />
      </View>
      {(post.community || post.remixOf || post.title) && <View className="gap-1 px-4 pt-3">{post.community && <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/community/[slug]', params: { slug: post.community!.slug } })} className="self-start"><Text className="font-semi text-sm text-link">in {post.community.name}</Text></Pressable>}{post.remixOf && <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/chain/[id]', params: { id: post.id } })} className="self-start"><Text className="font-semi text-sm text-link">Remix of @{post.remixOf.username}</Text></Pressable>}{post.title && <Text accessibilityRole="header" className="font-bold text-lg leading-6 text-text">{post.title}</Text>}</View>}
      {(post.text || post.quoteOf || post.quoteUnavailable || post.poll) ? <Body {...(detail ? {} : { accessible: false, onPress: () => open(post.id) })} className="gap-3 px-4 pt-3">{post.text ? <RichText text={post.text} lines={detail ? undefined : 8} className={long ? 'text-[21px] leading-[30px]' : 'text-base leading-6'} /> : null}{post.thread.length > 0 && (detail ? post.thread.map((t, i) => <View key={i} className="border-l-2 border-violet pl-3.5"><RichText text={t} className="text-base leading-6" /></View>) : <Text className="font-semi text-sm text-link">Read the thread, {post.thread.length + 1} parts</Text>)}{post.poll && <Poll post={post} />}<QuoteBox post={post} /></Body> : null}
      {post.media.length > 0 && <View className="mt-3">{post.media[0]!.type === 'image' && post.media.length === 1 ? <DoubleTapLike post={post}><MediaView post={post} /></DoubleTapLike> : <MediaView post={post} />}</View>}
      {post.remixes > 0 && <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/chain/[id]', params: { id: post.id } })} className="flex-row items-center gap-1.5 px-4 pt-2.5"><GitFork size={15} color={c.violet} /><Text className="font-semi text-sm text-link">{post.remixes === 1 ? 'See 1 remix' : `See ${post.remixes} remixes`}</Text></Pressable>}
      {post.aiAssisted && <View className="flex-row items-center gap-1.5 px-4 pt-2.5"><Sparkles size={13} color={c.muted} /><Text className="font-sans text-[13px] text-muted">Made with help from AI</Text></View>}
      <View className="flex-row items-center px-2.5 pt-1">
        <Action icon={Heart} n={post.counts.likes} label="Like" on={post.viewer.liked} color={c.pink} onPress={() => toggleLike(post)} />
        <Action icon={MessageCircle} n={post.counts.comments} label="Comments" onPress={() => { if (!detail) open(post.id); }} />
        <Action icon={Repeat2} n={post.counts.reposts} label="Repost" on={post.viewer.reposted} color={c.good} onPress={() => setMenu('repost')} />
        <Action icon={Send} label="Share" onPress={() => setMenu('send')} />
        <View className="flex-1" /><Action icon={Bookmark} label="Save" on={post.viewer.bookmarked} color={c.text} onPress={() => toggleSave(post)} />
      </View>
      <PostMenu post={post} kind={menu} onClose={() => setMenu(null)} onRemoved={onRemoved} />
    </View>
  );
});
