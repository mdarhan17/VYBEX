import '../global.css';
import { PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { WifiOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CreateSheet } from '@/components/CreateSheet';
import { Splash } from '@/components/Splash';
import { Button, Empty, ToastHost } from '@/components/ui';
import { queryClient } from '@/services/cache';
import { connectSocket } from '@/services/socket';
import { useSession } from '@/store/session';
import { ThemeScope, useTheme } from '@/theme/theme';
void SplashScreen.preventAutoHideAsync();
function Shell() {
  const { c, isLight } = useTheme(), status = useSession((s) => s.status), me = useSession((s) => s.me), start = useSession((s) => s.start);
  const inside = status === 'in' && Boolean(me), ready = inside && me!.emailVerified && me!.onboarded;
  useEffect(() => { void start(); }, [start]);
  useEffect(() => (ready ? connectSocket() : undefined), [ready]);
  if (status === 'loading') return <Splash />;
  if (status === 'offline') return <View className="flex-1 justify-center bg-bg"><Empty icon={WifiOff} title="VYBEX is out of reach" text="Check your internet. If you run the server yourself, make sure it is started and that this device can reach it." /><Button className="mx-10" label="Try again" onPress={() => void start()} /></View>;
  return <>
    <StatusBar style={isLight ? 'dark' : 'light'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={!inside}><Stack.Screen name="(auth)" /></Stack.Protected>
      <Stack.Protected guard={inside && !me!.emailVerified}><Stack.Screen name="verify" /></Stack.Protected>
      <Stack.Protected guard={inside && me!.emailVerified && !me!.onboarded}><Stack.Screen name="onboarding" /></Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" /><Stack.Screen name="post/[id]" /><Stack.Screen name="user/[username]" /><Stack.Screen name="user/follows" /><Stack.Screen name="tag/[tag]" />
        <Stack.Screen name="messages/index" /><Stack.Screen name="messages/new" /><Stack.Screen name="messages/[id]" /><Stack.Screen name="notifications" /><Stack.Screen name="search" options={{ animation: 'fade' }} /><Stack.Screen name="ai" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="create/post" options={{ animation: 'slide_from_bottom' }} /><Stack.Screen name="meme/templates" /><Stack.Screen name="meme/editor" options={{ gestureEnabled: false }} />
        <Stack.Screen name="settings/index" /><Stack.Screen name="settings/profile" /><Stack.Screen name="settings/privacy" /><Stack.Screen name="settings/devices" /><Stack.Screen name="settings/restricted" /><Stack.Screen name="settings/security" /><Stack.Screen name="settings/close-friends" />
        <Stack.Screen name="create/story" options={{ animation: 'slide_from_bottom' }} /><Stack.Screen name="create/snap" options={{ animation: 'slide_from_bottom' }} /><Stack.Screen name="story/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="community/new" /><Stack.Screen name="community/[slug]" /><Stack.Screen name="community/members" /><Stack.Screen name="battle/index" /><Stack.Screen name="battle/pick" /><Stack.Screen name="chain/[id]" /><Stack.Screen name="playlist/[id]" /><Stack.Screen name="playlist/history" />
      </Stack.Protected>
    </Stack>
    <CreateSheet /><ToastHost />
  </>;
}
export default function RootLayout() {
  const [fonts, err] = useFonts({ 'Jakarta-Medium': PlusJakartaSans_500Medium, 'Jakarta-SemiBold': PlusJakartaSans_600SemiBold, 'Jakarta-Bold': PlusJakartaSans_700Bold, 'Jakarta-ExtraBold': PlusJakartaSans_800ExtraBold });
  useEffect(() => { if (fonts || err) void SplashScreen.hideAsync(); }, [fonts, err]);
  if (!fonts && !err) return null;
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><QueryClientProvider client={queryClient}><ThemeScope><Shell /></ThemeScope></QueryClientProvider></SafeAreaProvider></GestureHandlerRootView>;
}
