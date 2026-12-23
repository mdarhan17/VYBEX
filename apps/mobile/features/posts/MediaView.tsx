import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Play } from 'lucide-react-native';
import { memo, useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import type { Media, Post } from '@vybex/shared';
import { IconButton } from '@/components/ui';
import { X } from 'lucide-react-native';
import { api, mediaUrl } from '@/services/api';
import { duration } from '@/utils/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
const MAX = 560;
export const useMediaWidth = () => Math.min(useWindowDimensions().width, MAX);
const ratio = (m: Media) => Math.min(1.91, Math.max(0.75, m.width && m.height ? m.width / m.height : 1));
/** Long videos continue where the person stopped, on any device. */
function InlineVideo({ m, w, track }: { m: Media; w: number; track?: string }) {
  const player = useVideoPlayer(mediaUrl(m.url) ?? null, (p) => { p.play(); });
  useEffect(() => {
    if (!track) return;
    let on = true, last = -1;
    void api.get<{ items: { id: string; positionMs: number }[] }>('/playlists/history').then((h) => { const at = (h.items.find((x) => x.id === track)?.positionMs ?? 0) / 1000; if (on && at > 5 && at < (m.durationMs ?? 0) / 1000 - 5) player.currentTime = at; }).catch(() => undefined);
    const save = () => { const t = Math.floor(player.currentTime * 1000); if (Math.abs(t - last) < 1000) return; last = t; void api.put(`/playlists/history/${track}`, { positionMs: t }).catch(() => undefined); };
    const h = setInterval(save, 8000); setTimeout(() => { if (on) save(); }, 1500);
    return () => { on = false; clearInterval(h); };
  }, [track, player, m.durationMs]);
  return <VideoView player={player} style={{ width: w, height: w / ratio(m), backgroundColor: '#000' }} nativeControls contentFit="contain" allowsPictureInPicture />;
}
/** The player is created only after a tap, so a long feed does not hold many videos in memory. */
function VideoCard({ m, w, track }: { m: Media; w: number; track?: string }) {
  const [on, setOn] = useState(false);
  if (m.status !== 'ready') return <View className="items-center justify-center gap-1 bg-card px-8" style={{ width: w, height: w * 0.6 }}><Text className="font-bold text-base text-text">{m.status === 'failed' ? 'This video could not be processed' : 'Getting your video ready'}</Text><Text className="text-center font-sans text-sm text-muted">{m.status === 'failed' ? 'Delete the post and upload another file.' : 'It will be visible to others when it is done.'}</Text></View>;
  if (on) return <InlineVideo m={m} w={w} track={track} />;
  return <Pressable accessibilityRole="button" accessibilityLabel="Play video" onPress={() => setOn(true)}><Image source={mediaUrl(m.thumbUrl)} style={{ width: w, height: w / ratio(m), backgroundColor: '#181B25' }} contentFit="cover" /><View className="absolute inset-0 items-center justify-center"><View className="h-16 w-16 items-center justify-center rounded-full bg-black/60"><Play size={28} color="#fff" fill="#fff" /></View></View>{m.durationMs && <View className="absolute bottom-3 right-3 rounded-md bg-black/70 px-1.5 py-0.5"><Text className="font-semi text-xs text-white">{duration(m.durationMs)}</Text></View>}</Pressable>;
}
export const MediaView = memo(function MediaView({ post, width, onLongPress }: { post: Pick<Post, 'media' | 'altText' | 'author'> & Partial<Pick<Post, 'id' | 'kind'>>; width?: number; onLongPress?: () => void }) {
  const full = useMediaWidth(), w = width ?? full, [page, setPage] = useState(0), [zoom, setZoom] = useState<number | null>(null), first = post.media[0];
  if (!first) return null;
  if (first.type === 'video') return <VideoCard m={first} w={w} track={post.kind === 'video' ? post.id : undefined} />;
  const h = w / ratio(first), n = post.media.length, alt = post.altText ?? `Image by ${post.author.displayName}`;
  const img = (m: Media, i: number) => <Pressable key={m.id} accessibilityRole="imagebutton" accessibilityLabel={n > 1 ? `${alt}, ${i + 1} of ${n}` : alt} onPress={() => setZoom(i)} onLongPress={onLongPress}><Image source={mediaUrl(m.url)} placeholder={mediaUrl(m.thumbUrl)} style={{ width: w, height: h, backgroundColor: '#181B25' }} contentFit="cover" recyclingKey={m.id} transition={120} /></Pressable>;
  return (
    <View style={{ width: w }}>
      {n === 1 ? img(first, 0) : <><FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={post.media} keyExtractor={(m) => m.id} renderItem={({ item, index }) => img(item, index)} getItemLayout={(_, i) => ({ length: w, offset: w * i, index: i })} onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))} scrollEventThrottle={64} /><View className="absolute bottom-3 w-full flex-row justify-center gap-1.5">{post.media.map((m, i) => <View key={m.id} className={`h-1.5 rounded-full ${i === page ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} />)}</View></>}
      <Viewer media={post.media} start={zoom} onClose={() => setZoom(null)} alt={alt} />
    </View>
  );
});
function Viewer({ media, start, onClose, alt }: { media: Media[]; start: number | null; onClose: () => void; alt: string }) {
  const { width, height } = useWindowDimensions(), top = useSafeAreaInsets().top;
  if (start === null) return null;
  return <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent><View className="flex-1 bg-black"><FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={media} initialScrollIndex={start} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} keyExtractor={(m) => m.id} renderItem={({ item }) => <Image source={mediaUrl(item.url)} accessibilityLabel={alt} style={{ width, height }} contentFit="contain" />} /><View className="absolute right-3" style={{ top: top + 6 }}><IconButton icon={X} label="Close" color="#fff" onPress={onClose} /></View></View></Modal>;
}
