import { LinearGradient } from 'expo-linear-gradient';
import type { Tabs } from 'expo-router';
import { Clapperboard, House, Laugh, type LucideIcon, Plus, UserRound } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { useEffect } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useUi } from '@/store/ui';
import { useTheme } from '@/theme/theme';
import { tap } from './ui';
type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
const TABS: Record<string, { label: string; icon: LucideIcon }> = { index: { label: 'Home', icon: House }, shorts: { label: 'Shorts', icon: Clapperboard }, create: { label: 'Create', icon: Plus }, memes: { label: 'MemeVerse', icon: Laugh }, profile: { label: 'Profile', icon: UserRound } };
/** Floating bar. The small echo mark from the logo slides to the active tab. */
export function TabBar({ state, emitter, navigateToTab }: Props) {
  const { c } = useTheme(), { width } = useWindowDimensions(), bottom = useSafeAreaInsets().bottom, w = Math.min(width - 28, 460), cell = w / 5, x = useSharedValue(state.index * cell);
  useEffect(() => { x.value = withSpring(state.index * cell, { damping: 18, stiffness: 220, reduceMotion: ReduceMotion.System }); }, [state.index, cell, x]);
  const mark = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] })), dark = state.routes[state.index]?.name === 'shorts';
  return (
    <View style={{ position: 'absolute', bottom: Math.max(bottom, 12), left: (width - w) / 2, width: w, boxShadow: '0 8px 28px rgba(0,0,0,.35)', borderRadius: 26 }}>
      <View accessibilityRole="tablist" className={`h-[66px] flex-row items-center rounded-[26px] border ${dark ? 'border-white/10' : 'border-line'}`} style={{ backgroundColor: dark ? 'rgba(17,19,27,.88)' : c.surface }}>
        <Animated.View style={[{ position: 'absolute', top: 6, left: 0, width: cell, alignItems: 'center' }, mark]}><Svg width={18} height={8} viewBox="0 0 18 8"><Path d="M2 1.5L9 6.5L16 1.5" stroke="#22D3EE" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg></Animated.View>
        {state.routes.map((r, i) => {
          const t = TABS[r.name]; if (!t) return null; const on = state.index === i, Icon = t.icon, col = on ? (dark ? '#fff' : c.text) : c.muted;
          const press = () => { tap(); if (r.name === 'create') return useUi.getState().setCreateOpen(true); const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true }); if (!on && !e.defaultPrevented) navigateToTab(r.key); };
          if (r.name === 'create') return <Pressable key={r.key} accessibilityRole="button" accessibilityLabel="Create" onPress={press} className="flex-1 items-center active:opacity-80"><LinearGradient colors={['#8B5CF6', '#387BFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 50, height: 46, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }}><Plus size={26} color="#fff" strokeWidth={2.6} /></LinearGradient></Pressable>;
          return <Pressable key={r.key} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={press} className="h-full flex-1 items-center justify-center gap-1 pt-2"><Icon size={22} color={col} strokeWidth={on ? 2.4 : 2} /><Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-semi text-[11px]" style={{ color: col }}>{t.label}</Text></Pressable>;
        })}
      </View>
    </View>
  );
}
