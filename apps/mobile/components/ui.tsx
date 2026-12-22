import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { BadgeCheck, ChevronLeft, CircleAlert, type LucideIcon, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, type TextInputProps, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInUp, FadeOut, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import type { UserCard } from '@vybex/shared';
import { mediaUrl } from '@/services/api';
import { useUi } from '@/store/ui';
import { ThemeScope, useTheme } from '@/theme/theme';

export const tap = (style: 'light' | 'success' = 'light') => { if (Platform.OS === 'web') return; void (style === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).catch(() => undefined); };

export function Button({ label, onPress, kind = 'primary', icon: Icon, loading, disabled, small, className = '' }: { label: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger' | 'light'; icon?: LucideIcon; loading?: boolean; disabled?: boolean; small?: boolean; className?: string }) {
  const { c } = useTheme(); const off = disabled || loading;
  const color = kind === 'quiet' ? c.text : kind === 'danger' ? c.bad : kind === 'light' ? '#12131A' : '#fff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(off), busy: Boolean(loading) }} disabled={off} onPress={() => { tap(); onPress(); }}
      className={`overflow-hidden rounded-full active:opacity-80 ${off ? 'opacity-50' : ''} ${kind === 'quiet' || kind === 'danger' ? 'bg-card' : kind === 'light' ? 'bg-white' : ''} ${className}`}>
      {kind === 'primary' && <LinearGradient colors={['#7C4DF0', '#2F6BEB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', inset: 0 }} />}
      <View className={`flex-row items-center justify-center gap-2 ${small ? 'min-h-9 px-4' : 'min-h-[52px] px-6'}`}>
        {loading ? <ActivityIndicator color={color} /> : <>{Icon && <Icon size={small ? 16 : 19} color={color} />}<Text numberOfLines={1} className={`font-bold ${small ? 'text-[13px]' : 'text-base'}`} style={{ color }}>{label}</Text></>}
      </View>
    </Pressable>
  );
}
export function IconButton({ icon: Icon, label, onPress, badge, color, size = 23, fill }: { icon: LucideIcon; label: string; onPress: () => void; badge?: number; color?: string; size?: number; fill?: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} new` : label} onPress={onPress} className="h-11 w-11 items-center justify-center rounded-full active:bg-card">
      <Icon size={size} color={color ?? c.text} fill={fill ?? 'none'} strokeWidth={2} />
      {Boolean(badge) && <Animated.View entering={ZoomIn.springify().reduceMotion(ReduceMotion.System)} style={{ position: 'absolute', right: 1, top: 1 }}><View className="min-w-[19px] items-center rounded-full border-2 border-bg bg-pink px-1"><Text maxFontSizeMultiplier={1.2} className="font-bold text-[10px] leading-[14px] text-white">{badge! > 99 ? '99+' : badge}</Text></View></Animated.View>}
    </Pressable>
  );
}
export function Avatar({ user, size = 40 }: { user: Pick<UserCard, 'avatarUrl' | 'displayName'> | null; size?: number }) {
  const uri = mediaUrl(user?.avatarUrl);
  return uri ? <Image source={uri} style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: '#262A38' }} contentFit="cover" accessible={false} recyclingKey={uri} />
    : <View className="items-center justify-center bg-violet" style={{ width: size, height: size, borderRadius: size * 0.36 }}><Text className="font-black text-white" style={{ fontSize: size * 0.42 }}>{(user?.displayName ?? 'V').charAt(0).toUpperCase()}</Text></View>;
}
export function Name({ user, className = 'text-[15px]' }: { user: UserCard; className?: string }) { return <View className="shrink flex-row items-center gap-1"><Text numberOfLines={1} className={`shrink font-bold text-text ${className}`}>{user.displayName}</Text>{user.isVerified && <BadgeCheck size={15} color="#fff" fill="#387BFF" accessibilityLabel="Verified" />}</View>; }
export function Header({ title, right, onBack, sub }: { title?: string; right?: ReactNode; onBack?: () => void; sub?: ReactNode }) {
  const top = useSafeAreaInsets().top;
  return <View className="bg-bg" style={{ paddingTop: top }}><View className="h-14 flex-row items-center gap-1 px-2"><IconButton icon={ChevronLeft} size={27} label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} /><View className="flex-1">{sub ?? <Text accessibilityRole="header" numberOfLines={1} className="font-bold text-lg text-text">{title}</Text>}</View>{right}</View></View>;
}
export function Field({ label, error, hint, className = '', ...p }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const { c, isLight } = useTheme(); const [on, setOn] = useState(false);
  return (
    <View className={`gap-1.5 ${className}`}>
      <Text className="font-semi text-sm text-muted">{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} selectionColor={c.violet} keyboardAppearance={isLight ? 'light' : 'dark'} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
        className={`rounded-2xl border bg-surface px-4 font-sans text-base text-text ${p.multiline ? 'min-h-24 py-3' : 'h-[52px]'} ${error ? 'border-bad' : on ? 'border-violet' : 'border-line'}`} style={{ outlineWidth: 0, ...(p.multiline ? { textAlignVertical: 'top' as const } : {}) }} />
      {(error || hint) && <Text accessibilityLiveRegion="polite" className={`font-sans text-[13px] ${error ? 'text-bad' : 'text-muted'}`}>{error ?? hint}</Text>}
    </View>
  );
}
export function Chip({ label, active, onPress, icon: Icon, disabled }: { label: string; active?: boolean; onPress: () => void; icon?: LucideIcon; disabled?: boolean }) {
  const { c } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(active), disabled }} onPress={onPress} className={`h-10 flex-row items-center gap-1.5 rounded-full px-4 ${active ? 'bg-text' : 'bg-card'} ${disabled ? 'opacity-50' : ''}`}>{Icon && <Icon size={15} color={active ? c.bg : c.text} />}<Text className={`font-semi text-sm ${active ? 'text-bg' : 'text-text'}`}>{label}</Text></Pressable>;
}
export function Tabs<T extends string>({ items, value, onChange }: { items: { key: T; label: string; disabled?: boolean }[]; value: T; onChange: (k: T) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0" contentContainerClassName="gap-5 px-4">{items.map((t) => <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: t.key === value, disabled: t.disabled }} onPress={() => onChange(t.key)} className="h-11 justify-center"><Text className={`font-bold text-[15px] ${t.key === value ? 'text-text' : 'text-muted'} ${t.disabled ? 'opacity-50' : ''}`}>{t.label}</Text>{t.key === value && <View className="absolute bottom-1 h-[3px] w-5 rounded-full bg-violet" />}</Pressable>)}</ScrollView>;
}
export function Empty({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: { label: string; onPress: () => void } }) { const { c } = useTheme(); return <View className="items-center gap-3 px-10 py-16"><Icon size={34} color={c.violet} /><Text className="text-center font-bold text-lg text-text">{title}</Text><Text className="text-center font-sans text-[15px] leading-6 text-muted">{text}</Text>{action && <Button small kind="quiet" className="mt-2" {...action} />}</View>; }
export const Failed = ({ error, retry }: { error: unknown; retry: () => void }) => <Empty icon={CircleAlert} title="This did not load" text={error instanceof Error ? error.message : 'Something broke.'} action={{ label: 'Try again', onPress: retry }} />;
export function Skeleton({ className = '' }: { className?: string }) { const o = useSharedValue(0.45); useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 800, reduceMotion: ReduceMotion.System }), -1, true); }, [o]); const s = useAnimatedStyle(() => ({ opacity: o.value })); return <Animated.View style={s}><View className={`bg-card ${className}`} /></Animated.View>; }
export const PostSkeleton = () => <View className="gap-3 px-4 py-5" accessibilityLabel="Loading">{[0, 1].map((i) => <View key={i} className="mb-6 gap-3"><View className="flex-row items-center gap-3"><Skeleton className="h-10 w-10 rounded-2xl" /><Skeleton className="h-4 w-36 rounded-full" /></View><Skeleton className="h-4 w-64 rounded-full" /><Skeleton className="h-72 w-full rounded-3xl" /></View>)}</View>;
export function Row({ icon: Icon, label, hint, onPress, danger, right, disabled }: { icon?: LucideIcon; label: string; hint?: string; onPress?: () => void; danger?: boolean; right?: ReactNode; disabled?: boolean }) {
  const { c } = useTheme();
  const body = <>{Icon && <Icon size={21} color={danger ? c.bad : c.text} />}<View className="flex-1"><Text className={`font-semi text-base ${danger ? 'text-bad' : 'text-text'}`}>{label}</Text>{hint && <Text className="font-sans text-[13px] leading-5 text-muted">{hint}</Text>}</View></>;
  // `right` may hold a button or switch, so it stays outside the pressable part. Screen readers cannot reach a control inside another one.
  return <View className={`flex-row items-center pr-5 ${disabled ? 'opacity-45' : ''}`}>{onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} accessibilityHint={hint} disabled={disabled} onPress={onPress} className="min-h-14 flex-1 flex-row items-center gap-4 py-2.5 pl-5 active:bg-card">{body}</Pressable> : <View className="min-h-14 flex-1 flex-row items-center gap-4 py-2.5 pl-5 pr-3">{body}</View>}{right}</View>;
}
export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) { const { c } = useTheme(); return <Row label={label} hint={hint} right={<Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.violet, false: c.line }} thumbColor="#fff" {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})} />} />; }

/** Bottom sheet. Drag it down, tap outside or press back to close. */
export function Sheet({ open, onClose, title, children, tall, force }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; tall?: boolean; force?: 'dark' }) {
  const { height } = useWindowDimensions(), bottom = useSafeAreaInsets().bottom, y = useSharedValue(height), [shown, setShown] = useState(open);
  useEffect(() => { if (open) { setShown(true); y.value = height; y.value = withSpring(0, { damping: 26, stiffness: 260, reduceMotion: ReduceMotion.System }); } else y.value = withTiming(height, { duration: 180 }, (done) => { if (done) scheduleOnRN(setShown, false); }); }, [open, height, y]);
  const pan = Gesture.Pan().activeOffsetY(8).onUpdate((e) => { y.value = Math.max(0, e.translationY); }).onEnd((e) => { if (e.translationY > 110 || e.velocityY > 900) scheduleOnRN(onClose); else y.value = withSpring(0, { damping: 26, stiffness: 260 }); });
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] })), dim = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, y.value / 500) }));
  if (!shown) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}><ThemeScope force={force}>
        <Animated.View style={[{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,.62)' }, dim]}><Pressable accessibilityLabel="Close" className="flex-1" onPress={onClose} /></Animated.View>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', pointerEvents: 'box-none' }}>
          <Animated.View style={[body, tall ? { height: height * 0.72 } : { maxHeight: height * 0.86 }]}>
            <View accessibilityViewIsModal className="shrink rounded-t-[28px] bg-surface" style={{ paddingBottom: bottom + 10, ...(tall ? { flex: 1 } : {}) }}>
              <GestureDetector gesture={pan}><View className="items-center pb-2 pt-3"><View className="h-1 w-10 rounded-full bg-line" />{title && <Text accessibilityRole="header" className="mt-3 font-bold text-[17px] text-text">{title}</Text>}</View></GestureDetector>
              {children}
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </ThemeScope></GestureHandlerRootView>
    </Modal>
  );
}
export function Confirm({ open, title, text, action, onConfirm, onClose, danger = true }: { open: boolean; title: string; text: string; action: string; onConfirm: () => void; onClose: () => void; danger?: boolean }) { return <Sheet open={open} onClose={onClose} title={title}><View className="gap-3 px-5 pb-3 pt-1"><Text className="mb-2 text-center font-sans text-[15px] leading-6 text-muted">{text}</Text><Button label={action} kind={danger ? 'danger' : 'primary'} onPress={() => { onClose(); onConfirm(); }} /><Button label="Cancel" kind="quiet" onPress={onClose} /></View></Sheet>; }
export function ToastHost() {
  const t = useUi((s) => s.toast), hide = useUi((s) => s.hideToast), top = useSafeAreaInsets().top;
  useEffect(() => { if (!t) return; const h = setTimeout(() => hide(t.id), t.kind === 'error' ? 5000 : 2800); return () => clearTimeout(h); }, [t, hide]);
  if (!t) return null;
  return <Animated.View key={t.id} entering={FadeInUp.duration(180)} exiting={FadeOut} style={{ position: 'absolute', top: top + 8, left: 16, right: 16, alignItems: 'center' }}><Pressable accessibilityRole="alert" accessibilityLiveRegion="assertive" onPress={() => hide(t.id)} className={`flex-row items-center gap-2 rounded-2xl px-4 py-3 ${t.kind === 'error' ? 'bg-bad' : 'bg-text'}`}><Text className={`shrink font-semi text-sm ${t.kind === 'error' ? 'text-white' : 'text-bg'}`}>{t.text}</Text><X size={15} color={t.kind === 'error' ? '#fff' : '#888'} /></Pressable></Animated.View>;
}
export const DemoTag = () => <View className="rounded-md bg-card px-1.5 py-0.5"><Text className="font-semi text-[11px] text-muted">Demo</Text></View>;
export const MockNote = () => <Text className="font-sans text-[13px] leading-5 text-muted">Sample text. No AI provider is connected to this server yet.</Text>;
