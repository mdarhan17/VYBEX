import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Ban, Download, LogOut, MonitorSmartphone, Moon, ShieldCheck, Trash2, UserRoundPen } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, Share, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Button, Chip, Confirm, Field, Header, Row, Sheet } from '@/components/ui';
import { API, api, clearTokens, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { type ThemeMode, useThemeStore } from '@/theme/theme';
const THEMES: [ThemeMode, string][] = [['dark', 'Dark'], ['amoled', 'AMOLED black'], ['light', 'Light'], ['system', 'Match phone']];
export default function Settings() {
  const me = useSession((s) => s.me)!, logout = useSession((s) => s.logout), mode = useThemeStore((s) => s.mode), setMode = useThemeStore((s) => s.setMode), [out, setOut] = useState(false), [del, setDel] = useState(false), [pw, setPw] = useState(''), [err, setErr] = useState<string>();
  const exp = useMutation({ mutationFn: async () => { const json = JSON.stringify(await api.get<object>('/users/me/export'), null, 2); if (Platform.OS === 'web') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'vybex-data.json'; a.click(); return; } const f = new File(Paths.cache, 'vybex-data.json'); if (f.exists) f.delete(); f.create(); f.write(json); if (Platform.OS === 'ios') await Share.share({ url: f.uri }); else { const S = await import('expo-sharing'); await S.shareAsync(f.uri, { mimeType: 'application/json' }); } }, onError: (e) => toast(errorText(e), 'error') });
  const remove = useMutation({ mutationFn: () => api.post('/users/me/delete', { password: pw }), onSuccess: async () => { await clearTokens(); useSession.getState().signedOut('Your account will be deleted in 30 days. Log in before then to keep it.'); }, onError: (e) => setErr(errorText(e)) });
  return <View className="flex-1 bg-bg"><Header title="Settings" /><ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
    <Row icon={UserRoundPen} label="Edit profile" hint={`@${me.username}`} onPress={() => router.push('/settings/profile')} /><Row icon={ShieldCheck} label="Privacy and notifications" onPress={() => router.push('/settings/privacy')} /><Row icon={Ban} label="Blocked and muted" onPress={() => router.push('/settings/restricted')} /><Row icon={MonitorSmartphone} label="Devices" hint="Where you are logged in" onPress={() => router.push('/settings/devices')} />
    <View className="gap-3 px-5 py-4"><View className="flex-row items-center gap-4"><Moon size={21} color="#8B5CF6" /><Text className="font-semi text-base text-text">Appearance</Text></View><View className="flex-row flex-wrap gap-2">{THEMES.map(([k, l]) => <Chip key={k} label={l} active={mode === k} onPress={() => setMode(k)} />)}</View></View>
    <Row icon={Download} label={exp.isPending ? 'Preparing your data' : 'Download your data'} hint="Posts, comments, messages you sent and settings, as a JSON file" onPress={() => exp.mutate()} disabled={exp.isPending} /><Row icon={LogOut} label="Log out" onPress={() => setOut(true)} /><Row icon={Trash2} danger label="Delete account" onPress={() => { setPw(''); setErr(undefined); setDel(true); }} />
    <Text className="px-5 pt-6 font-sans text-[13px] leading-5 text-muted">VYBEX 0.1.0, phase 1{__DEV__ ? `\nServer: ${API}` : ''}</Text></ScrollView>
    <Confirm open={out} onClose={() => setOut(false)} danger={false} title="Log out?" text="Messages that have not been sent yet will be lost." action="Log out" onConfirm={() => void logout()} />
    <Sheet open={del} onClose={() => setDel(false)} title="Delete your account?"><View className="gap-4 px-5 pb-3"><Text className="font-sans text-[15px] leading-6 text-muted">Your profile and posts disappear now. After 30 days everything is erased for good. If you log in before then, your account comes back.</Text><Field label="Your password" secureTextEntry autoComplete="current-password" value={pw} onChangeText={setPw} error={err} /><Button kind="danger" label="Delete account" loading={remove.isPending} disabled={!pw} onPress={() => remove.mutate()} /></View></Sheet></View>;
}
