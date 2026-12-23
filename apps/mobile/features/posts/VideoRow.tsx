import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Post } from '@vybex/shared';
import { mediaUrl } from '@/services/api';
import { duration } from '@/utils/format';
export function VideoRow({ post: p, positionMs = 0, right }: { post: Post; positionMs?: number; right?: ReactNode }) {
  const m = p.media[0], total = m?.durationMs ?? 0;
  return <View className="flex-row items-center pr-2"><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })} className="flex-1 flex-row items-center gap-3 py-2 pl-4"><View className="h-[76px] w-32 overflow-hidden rounded-2xl bg-card"><Image source={mediaUrl(m?.thumbUrl)} style={{ flex: 1 }} contentFit="cover" />{total > 0 && <Text className="absolute bottom-1.5 right-1.5 overflow-hidden rounded bg-black/75 px-1 font-semi text-[11px] text-white">{duration(total)}</Text>}{positionMs > 0 && total > 0 && <View className="absolute bottom-0 left-0 h-1 bg-violet" style={{ width: `${Math.min(100, (positionMs / total) * 100)}%` }} />}</View><View className="flex-1"><Text numberOfLines={2} className="font-bold text-[15px] leading-5 text-text">{p.title || p.text || 'Video'}</Text><Text className="font-sans text-sm text-muted">{p.author.displayName}</Text></View></Pressable>{right}</View>;
}
