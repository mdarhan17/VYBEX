import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Button, Field, Header } from '@/components/ui';
import { api, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
interface Setup { secret: string; uri: string; qr: string[] }
const Qr = ({ rows }: { rows: string[] }) => { const n = rows.length; return <View accessibilityLabel="QR code for your authenticator app" className="self-center rounded-3xl bg-white p-4"><Svg width={196} height={196} viewBox={`0 0 ${n} ${n}`}><Rect width={n} height={n} fill="#fff" /><Path d={rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === '1' ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} fill="#000" /></Svg></View>; };
export default function Security() {
  const on = useSession((s) => s.me?.twoFactor), refresh = useSession((s) => s.refreshMe), [setup, setSetup] = useState<Setup | null>(null), [code, setCode] = useState(''), [codes, setCodes] = useState<string[] | null>(null), [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(undefined); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } }, copy = async (t: string) => { await Clipboard.setStringAsync(t); toast('Copied'); };
  const P = ({ children }: { children: string }) => <Text className="font-sans text-base leading-6 text-muted">{children}</Text>;
  return <View className="flex-1 bg-bg"><Header title="Two-factor login" /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 18, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
    {codes ? <><P>Two-factor login is on, and your other devices were logged out. Save these backup codes somewhere safe. Each works once, if you lose your phone. They are not shown again.</P><View className="flex-row flex-wrap justify-between gap-y-3 rounded-3xl bg-card p-5">{codes.map((c) => <Text key={c} selectable className="w-1/2 font-bold text-lg text-text">{c}</Text>)}</View><Button label="Copy codes" kind="quiet" onPress={() => void copy(codes.join('\n'))} /><Button label="I saved them" onPress={() => setCodes(null)} /></>
      : on ? <><P>Two-factor login is on. Logging in needs your password and a code from your authenticator app.</P><Field label="Code, to turn it off" value={code} onChangeText={setCode} error={err} autoCapitalize="none" autoComplete="one-time-code" maxLength={12} /><Button kind="danger" label="Turn off" loading={busy} disabled={code.trim().length < 6} onPress={() => void run(async () => { await api.post('/auth/2fa/disable', { code }); setCode(''); await refresh(); toast('Two-factor login is off'); })} /></>
        : setup ? <><P>Scan this with an authenticator app, such as Google Authenticator. On this phone, open the app directly or copy the key.</P><Qr rows={setup.qr} /><View className="flex-row gap-3"><Button className="flex-1" small kind="quiet" label="Open app" onPress={() => { Linking.openURL(setup.uri).catch(() => toast('No authenticator app found', 'error')); }} /><Button className="flex-1" small kind="quiet" label="Copy key" onPress={() => void copy(setup.secret)} /></View><Field label="6-digit code from the app" value={code} onChangeText={setCode} error={err} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" /><Button label="Turn on" loading={busy} disabled={code.length < 6} onPress={() => void run(async () => { const r = await api.post<{ backupCodes: string[] }>('/auth/2fa/enable', { code }); setCodes(r.backupCodes); setSetup(null); setCode(''); await refresh(); })} /></>
          : <><P>Add a second step at login, so your password alone is not enough to get into your account.</P>{err && <Text className="font-sans text-sm text-bad">{err}</Text>}<Button label="Set up" loading={busy} onPress={() => void run(async () => setSetup(await api.post<Setup>('/auth/2fa/setup')))} /></>}
  </ScrollView></View>;
}
