import { router } from 'expo-router';
import { Camera, ChartNoAxesColumn, CirclePlus, Clapperboard, ImagePlus, Laugh, Lightbulb, type LucideIcon, MonitorPlay, Radio } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useUi } from '@/store/ui';
import { useTheme } from '@/theme/theme';
import { Row, Sheet } from './ui';
const go = (kind: string) => () => router.push({ pathname: '/create/post', params: { kind } });
const MAIN: { icon: LucideIcon; label: string; bg: string; onPress: () => void }[] = [
  { icon: Laugh, label: 'Create meme', bg: '#D9307A', onPress: () => router.push('/meme/templates') }, { icon: ImagePlus, label: 'Create post', bg: '#6D3FE0', onPress: go('image') }, { icon: Clapperboard, label: 'Upload Short', bg: '#2563D9', onPress: go('short') },
];
const MORE: { icon: LucideIcon; label: string; hint: string; onPress?: () => void }[] = [
  { icon: Lightbulb, label: 'Write thought', hint: 'Text only', onPress: go('text') }, { icon: ChartNoAxesColumn, label: 'Create poll', hint: 'Two to four options', onPress: go('poll') }, { icon: MonitorPlay, label: 'Upload long video', hint: 'Up to 10 minutes', onPress: go('video') },
  { icon: Camera, label: 'Capture snap', hint: 'Opens once, for one person', onPress: () => router.push('/create/snap') }, { icon: CirclePlus, label: 'Add story', hint: 'Visible for 24 hours', onPress: () => router.push('/create/story') }, { icon: Radio, label: 'Go live', hint: 'Not built yet. It needs a streaming service.' },
];
export function CreateSheet() {
  const open = useUi((s) => s.createOpen), set = useUi((s) => s.setCreateOpen), { c } = useTheme();
  const then = (f: () => void) => () => { set(false); f(); };
  return <Sheet open={open} onClose={() => set(false)}><ScrollView showsVerticalScrollIndicator={false}>
    <View className="flex-row gap-3 px-5 pb-3 pt-2">{MAIN.map((m) => <Pressable key={m.label} accessibilityRole="button" accessibilityLabel={m.label} onPress={then(m.onPress)} className="h-32 flex-1 justify-between rounded-3xl p-4 active:opacity-80" style={{ backgroundColor: m.bg }}><m.icon size={28} color="#fff" /><Text className="font-bold text-[15px] leading-5 text-white">{m.label}</Text></Pressable>)}</View>
    {MORE.map((m) => <Row key={m.label} icon={m.icon} label={m.label} hint={m.hint} disabled={!m.onPress} onPress={then(m.onPress ?? (() => undefined))} />)}<View style={{ height: 4, backgroundColor: c.surface }} />
  </ScrollView></Sheet>;
}
