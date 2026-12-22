import { useState } from 'react';
import { Button, Field } from '@/components/ui';
import { AuthScreen, DevCode } from '@/features/auth/AuthScreen';
import { api, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
export default function Verify() {
  const me = useSession((s) => s.me), dev = useSession((s) => s.devCode), setDev = useSession((s) => s.setDevCode), refresh = useSession((s) => s.refreshMe), logout = useSession((s) => s.logout), [code, setCode] = useState(''), [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  const go = async () => { if (!/^\d{6}$/.test(code)) return setErr('Enter the 6-digit code'); setErr(undefined); setBusy(true); try { await api.post('/auth/verify-email', { code }); await refresh(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };
  const again = async () => { try { const r = await api.post<{ devCode?: string }>('/auth/verify-email/resend'); setDev(r.devCode ?? null); toast('New code sent'); } catch (e) { setErr(errorText(e)); } };
  return <AuthScreen back={false} title="Confirm your email" text={`Enter the code we sent to ${me?.email}.`}><DevCode code={dev} /><Field label="6-digit code" value={code} onChangeText={setCode} error={err} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" autoFocus onSubmitEditing={go} /><Button label="Confirm" loading={busy} onPress={go} /><Button label="Send a new code" kind="quiet" onPress={again} /><Button label="Use another account" kind="quiet" onPress={() => void logout()} /></AuthScreen>;
}
