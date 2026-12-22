import { router } from 'expo-router';
import { useState } from 'react';
import { forgotBody, resetBody } from '@vybex/validation';
import { Button, Field } from '@/components/ui';
import { AuthScreen, DevCode } from '@/features/auth/AuthScreen';
import { api, errorText } from '@/services/api';
import { toast } from '@/store/ui';
export default function Forgot() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [code, setCode] = useState(''), [password, setPassword] = useState(''), [dev, setDev] = useState<string | null>(null), [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { setErr(undefined); setBusy(true); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };
  const send = () => { const p = forgotBody.safeParse({ email }); if (!p.success) return setErr(p.error.issues[0]?.message); void run(async () => { const r = await api.post<{ devCode?: string }>('/auth/forgot-password', p.data); setDev(r.devCode ?? null); setSent(true); }); };
  const reset = () => { const p = resetBody.safeParse({ email, code, password }); if (!p.success) return setErr(p.error.issues[0]?.message); void run(async () => { await api.post('/auth/reset-password', p.data); toast('Password changed. Log in with the new one.'); router.replace('/login'); }); };
  if (!sent) return <AuthScreen title="Reset your password" text="Enter your email and we will send a 6-digit code."><Field label="Email" value={email} onChangeText={setEmail} error={err} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" onSubmitEditing={send} /><Button label="Send code" loading={busy} onPress={send} /></AuthScreen>;
  return <AuthScreen title="Check your email" text={`If ${email} has an account, a code is on its way. It works for 15 minutes.`} onBack={() => setSent(false)}><DevCode code={dev} /><Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" /><Field label="New password" value={password} onChangeText={setPassword} error={err} secureTextEntry autoComplete="new-password" hint="Changing it logs out all your devices" /><Button label="Change password" loading={busy} onPress={reset} /></AuthScreen>;
}
