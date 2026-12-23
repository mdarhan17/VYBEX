import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Pressable, Text, View } from 'react-native';
import type { ChainNode } from '@vybex/shared';
import { Failed, Header, Name, PostSkeleton } from '@/components/ui';
import { api, mediaUrl } from '@/services/api';
import { ago, count } from '@/utils/format';
interface Line { node: ChainNode; depth: number }
/** Children directly under their parent, oldest first. */
export function layoutChain(items: ChainNode[]): Line[] {
  const kids = new Map<string | null, ChainNode[]>(); for (const n of items) kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n]);
  const out: Line[] = [], walk = (p: string | null, depth: number) => { for (const n of kids.get(p) ?? []) { out.push({ node: n, depth }); walk(n.post.id, depth + 1); } }; walk(null, 0); return out;
}
export default function Chain() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useQuery({ queryKey: ['chain', id], queryFn: () => api.get<{ items: ChainNode[] }>(`/posts/${id}/chain`) }), lines = layoutChain(q.data?.items ?? []);
  return <View className="flex-1 bg-bg"><Header title="Meme chain" />{q.isPending ? <PostSkeleton /> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50, width: '100%', maxWidth: 600, alignSelf: 'center' }}><Text className="pb-4 font-sans text-[15px] leading-[22px] text-muted">{lines.length > 1 ? `One meme, ${count(lines.length - 1, 'remix', 'remixes')}. Tap any version to open it.` : 'No remixes yet. Open the meme menu and choose Remix to make the first.'}</Text>{lines.map(({ node: { post: p }, depth }) => { const d = Math.min(depth, 5), here = p.id === id; return <View key={p.id} className="flex-row" style={{ paddingLeft: d * 22 }}>{d > 0 && <View className="mr-2 h-12 w-4 rounded-bl-2xl border-b-2 border-l-2 border-violet" />}<Pressable accessibilityRole="button" accessibilityLabel={`${depth ? 'Remix' : 'Original'} by ${p.author.displayName}`} onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })} className={`mb-3 flex-1 flex-row items-center gap-3 rounded-3xl p-2.5 active:opacity-80 ${here ? 'border-2 border-violet bg-card' : 'bg-card'}`}><Image source={mediaUrl(p.media[0]?.thumbUrl)} style={{ width: 76, height: 76, borderRadius: 16 }} contentFit="cover" /><View className="flex-1 gap-0.5"><Name user={p.author} /><Text className="font-sans text-sm text-muted">{depth ? `Remix, ${ago(p.createdAt)}` : `Original, ${ago(p.createdAt)}`}</Text><Text className="font-sans text-sm text-muted">{count(p.counts.likes, 'like')}</Text></View></Pressable></View>; })}</ScrollView>}</View>;
}
