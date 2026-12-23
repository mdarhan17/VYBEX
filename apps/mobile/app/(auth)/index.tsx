import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicConfig } from '@vybex/shared';
import { LogoMark } from '@/components/Logo';
import { Button } from '@/components/ui';
import { GoogleButton, googleReady } from '@/features/auth/GoogleButton';
import { api } from '@/services/api';
import { useSession } from '@/store/session';
import { ThemeScope } from '@/theme/theme';
const SLIDES = [
  { art: require('@/assets/slide-meme.webp'), bg: '#FF4D94', title: 'Memes get their own universe', text: 'Pick a template, add your line, and let the feed decide.' },
  { art: require('@/assets/slide-chat.webp'), bg: '#387BFF', title: 'Talk about it right away', text: 'Send any post into a chat and see replies as they are typed.' },
  { art: require('@/assets/slide-mode.webp'), bg: '#8B5CF6', title: 'Change the vibe in one tap', text: 'Chill, Learn, Gaming or Local. Your feed switches with you.' },
];
export default function Welcome() {
  const { width } = useWindowDimensions(), { top, bottom } = useSafeAreaInsets(), [at, setAt] = useState(0), [h, setH] = useState(0), notice = useSession((s) => s.notice);
  const cfg = useQuery({ queryKey: ['config'], queryFn: () => api.get<PublicConfig>('/config') }).data;
  return (
    <ThemeScope force="dark"><View className="flex-1 bg-bg" style={{ paddingTop: top + 14, paddingBottom: bottom + 14 }}>
      <View className="flex-row items-center gap-2.5 px-6 pb-3"><LogoMark size={34} /><Text className="font-black text-2xl tracking-tight text-text">VYBEX</Text></View>
      {notice && <Text className="px-6 pb-3 font-sans text-sm text-muted">{notice}</Text>}
      <FlatList style={{ flex: 1 }} extraData={h} onLayout={(e) => setH(e.nativeEvent.layout.height)} horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={SLIDES} keyExtractor={(s) => s.title} onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))} scrollEventThrottle={64}
        renderItem={({ item }) => <View style={{ width, height: h }} className="px-5"><View className="flex-1 items-center justify-center overflow-hidden rounded-[36px]" style={{ backgroundColor: item.bg }}><Image source={item.art} style={{ width: '86%', height: '86%' }} contentFit="contain" accessible={false} /></View><View className="gap-2 px-1 pb-4 pt-6"><Text className="font-black text-[30px] leading-9 tracking-tight text-text">{item.title}</Text><Text className="font-sans text-base leading-6 text-muted">{item.text}</Text></View></View>} />
      <View className="flex-row gap-1.5 px-6 pb-5" accessibilityLabel={`Page ${at + 1} of 3`}>{SLIDES.map((s, i) => <View key={s.title} className={`h-1.5 rounded-full ${i === at ? 'w-7 bg-text' : 'w-1.5 bg-line'}`} />)}</View>
      <View className="gap-3 px-6"><Button label="Create account" onPress={() => router.push('/register')} /><Button label="Log in" kind="quiet" onPress={() => router.push('/login')} />
        {cfg?.auth.googleClientId && googleReady && <GoogleButton clientId={cfg.auth.googleClientId} />}
        <View className="flex-row gap-3">{!(cfg?.auth.googleClientId && googleReady) && <Button className="flex-1" small kind="quiet" disabled label="Google" onPress={() => undefined} />}<Button className="flex-1" small kind="quiet" disabled label="Apple" onPress={() => undefined} /><Button className="flex-1" small kind="quiet" disabled label="Phone" onPress={() => undefined} /></View>
        <Text className="text-center font-sans text-[13px] leading-[18px] text-muted">{cfg?.auth.googleClientId && googleReady ? 'Apple and phone sign-in are not available yet.' : 'Google, Apple and phone sign-in are not set up yet. Use your email.'}</Text></View>
    </View></ThemeScope>
  );
}
