import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useTheme } from '@/theme/theme';
export default function TabsLayout() { const { c } = useTheme(); return <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}><Tabs.Screen name="index" /><Tabs.Screen name="shorts" /><Tabs.Screen name="create" /><Tabs.Screen name="memes" /><Tabs.Screen name="profile" /></Tabs>; }
