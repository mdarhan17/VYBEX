import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Heart, Laugh, Plus, Swords } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MEME_CATEGORIES, type MemeCategory, type Post } from '@vybex/shared';
import { Button, Chip, Empty, Failed, IconButton, Name, Skeleton, Tabs } from '@/components/ui';
import { DoubleTapLike } from '@/features/posts/PostCard';
import { usePosts, useRefresh } from '@/features/posts/PostList';
import { api, mediaUrl } from '@/services/api';
import { flat } from '@/services/cache';
import { useTheme } from '@/theme/theme';
import { cap, compact, count } from '@/utils/format';
type Sort = 'hot' | 'fresh' | 'for-you';
const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
function Tile({ post, w }: { post: Post; w: number }) {
  const { c } = useTheme(), m = post.media[0]; if (!m) return null;
  return <View className="p-1.5"><DoubleTapLike post={post} onSingle={() => openPost(post.id)}><View className="overflow-hidden rounded-[20px] bg-card" accessible accessibilityRole="imagebutton" accessibilityLabel={`Meme by ${post.author.displayName}. ${post.altText ?? post.text}. ${count(post.counts.likes, 'like')}`}><Image source={mediaUrl(m.url)} placeholder={mediaUrl(m.thumbUrl)} style={{ width: w - 12, height: (w - 12) / Math.max(0.6, m.width / m.height) }} contentFit="cover" recyclingKey={m.id} transition={120} /></View></DoubleTapLike><View className="flex-row items-center gap-1.5 px-1.5 pb-1.5 pt-2"><Text numberOfLines={1} className="flex-1 font-semi text-[13px] text-muted">@{post.author.username}</Text><Heart size={14} color={post.viewer.liked ? c.pink : c.muted} fill={post.viewer.liked ? c.pink : 'none'} /><Text className="font-semi text-[13px] text-muted">{compact(post.counts.likes)}</Text></View></View>;
}
export default function MemeVerse() {
  const { c } = useTheme(), top = useSafeAreaInsets().top, { width } = useWindowDimensions(), [sort, setSort] = useState<Sort>('hot'), [cat, setCat] = useState<MemeCategory | null>(null), cols = width > 700 ? 3 : 2, W = Math.min(width, 900);
  const q = usePosts(['memes', sort, cat ?? 'all'], '/feed/memes', { sort, category: cat ?? undefined }), day = useQuery({ queryKey: ['meme-of-day'], queryFn: () => api.get<{ post: Post | null }>('/feed/memes/of-the-day'), staleTime: 300_000 }), refresh = useRefresh(() => Promise.all([q.refetch(), day.refetch()])), best = day.data?.post, bm = best?.media[0];
  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: top }}>
      <View className="flex-row items-center justify-between px-4 pb-1 pt-2"><Text accessibilityRole="header" className="font-black text-[30px] tracking-tight text-text">MemeVerse</Text><View className="flex-row items-center gap-1"><IconButton icon={Swords} label="Meme battles" onPress={() => router.push('/battle')} /><Button small icon={Plus} label="Make a meme" onPress={() => router.push('/meme/templates')} /></View></View>
      <Tabs<Sort> items={[{ key: 'hot', label: 'Hot' }, { key: 'fresh', label: 'Fresh' }, { key: 'for-you', label: 'For you' }]} value={sort} onChange={setSort} />
      <FlashList key={`${sort}${cat}${cols}`} style={{ width: W, alignSelf: 'center' }} masonry numColumns={cols} data={flat(q.data)} keyExtractor={(p) => p.id} renderItem={({ item }) => <Tile post={item} w={(W - 16) / cols} />} contentContainerStyle={{ paddingHorizontal: 8 }} showsVerticalScrollIndicator={false} refreshControl={refresh} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }}
        ListHeaderComponent={<View className="pb-2"><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-2 py-3"><Chip label="All" active={!cat} onPress={() => setCat(null)} />{MEME_CATEGORIES.map((m) => <Chip key={m} label={cap(m)} active={cat === m} onPress={() => setCat(cat === m ? null : m)} />)}</ScrollView>
          {sort === 'hot' && !cat && best && bm && <Pressable accessibilityRole="button" accessibilityLabel={`Meme of the day by ${best.author.displayName}`} onPress={() => openPost(best.id)} className="mx-1.5 overflow-hidden rounded-[28px] bg-card active:opacity-90"><Image source={mediaUrl(bm.url)} style={{ width: '100%', aspectRatio: Math.max(1, bm.width / bm.height) }} contentFit="cover" /><View className="gap-0.5 p-4"><Text className="font-black text-xl text-text">Meme of the day</Text><View className="flex-row items-center gap-1.5"><Name user={best.author} className="text-sm" /><Text className="font-sans text-sm text-muted">{count(best.counts.likes, 'like')} in the last day{best.isDemo ? ', demo data' : ''}</Text></View></View></Pressable>}</View>}
        ListEmptyComponent={q.isPending ? <View className="flex-row flex-wrap">{[0, 1, 2, 3].map((i) => <View key={i} className="w-1/2 p-1.5"><Skeleton className="h-52 rounded-[20px]" /></View>)}</View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={Laugh} title={cat ? `No ${cat} memes yet` : 'No memes yet'} text="Pick a template, add your line and post it." action={{ label: 'Make a meme', onPress: () => router.push('/meme/templates') }} />}
        ListFooterComponent={<View style={{ height: 120 }}>{q.isFetchingNextPage && <ActivityIndicator className="mt-6" color={c.violet} />}</View>} />
    </View>
  );
}
