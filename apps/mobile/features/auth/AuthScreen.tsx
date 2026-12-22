import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/ui';
export function AuthScreen({ title, text, children, back = true, onBack }: { title: string; text?: string; children: ReactNode; back?: boolean; onBack?: () => void }) {
  const { top, bottom } = useSafeAreaInsets();
  return <View className="flex-1 bg-bg">{back ? <Header onBack={onBack} /> : <View style={{ height: top + 32 }} />}<KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, paddingTop: 12, paddingBottom: bottom + 24, gap: 18, width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1 }}><View className="mb-1 gap-2"><Text accessibilityRole="header" className="font-black text-[32px] leading-[38px] tracking-tight text-text">{title}</Text>{text && <Text className="font-sans text-base leading-6 text-muted">{text}</Text>}</View>{children}</ScrollView></KeyboardAvoidingView></View>;
}
/** Shown only when the server runs without email delivery. */
export const DevCode = ({ code }: { code: string | null }) => (code ? <View className="rounded-2xl border border-dashed border-line p-4"><Text className="font-sans text-sm leading-5 text-muted">Development server: no email is sent. Your code is <Text selectable className="font-bold text-text">{code}</Text></Text></View> : null);
