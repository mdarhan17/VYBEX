import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { dateOfBirth, username, z } from '@vybex/validation';
import { Button, Field } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { pendingGoogle } from '@/features/auth/google';
import { ApiError, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { typeDate } from '@/utils/format';
import { goBack } from '@/utils/nav';
const schema = z.object({ username, dateOfBirth });
/** A new person coming from Google still picks a username and confirms their age. */
export default function FinishGoogle() { return pendingGoogle.otp ? <GoogleCode /> : <GoogleSignup />; }
function GoogleCode() {
  const google = useSession((s) => s.google), [token] = useState(pendingGoogle.idToken), [otp, setOtp] = useState(''), [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  if (!token) return <Redirect href="/" />;
  const go = async () => { setBusy(true); setErr(undefined); try { await google({ idToken: token, otp }); pendingGoogle.idToken = null; } catch (e) { setErr(errorText(e)); setBusy(false); } };
  return <AuthScreen title="Enter your code"><Field label="Login code" value={otp} onChangeText={setOtp} error={err} hint="From your authenticator app, or one of your backup codes" autoFocus autoCapitalize="none" autoComplete="one-time-code" maxLength={12} onSubmitEditing={() => void go()} /><Button label="Log in" loading={busy} disabled={otp.trim().length < 6} onPress={() => void go()} /></AuthScreen>;
}
function GoogleSignup() {
  const google = useSession((s) => s.google), [token] = useState(pendingGoogle.idToken), [err, setErr] = useState<string>(), f = useForm<{ username: string; dateOfBirth: string }>({ resolver: zodResolver(schema), mode: 'onTouched', defaultValues: { username: '', dateOfBirth: '' } });
  if (!token) return <Redirect href="/" />;
  const go = f.handleSubmit(async (b) => { setErr(undefined); try { await google({ idToken: token, ...b }); pendingGoogle.idToken = null; } catch (e) { if (e instanceof ApiError && e.code === 'username_taken') f.setError('username', { message: e.message }); else if (e instanceof ApiError && e.code === 'social_invalid') setErr('This took too long. Go back and continue with Google again.'); else setErr(errorText(e)); } });
  return <AuthScreen title="Almost done" text="Google confirmed your email. Two more things." onBack={() => { pendingGoogle.idToken = null; goBack(); }}>
    <Controller control={f.control} name="username" render={({ field: x, fieldState: s }) => <Field label="Username" value={x.value} onChangeText={(t) => x.onChange(t.toLowerCase().replace(/\s/g, ''))} onBlur={x.onBlur} error={s.error?.message} hint="Letters, numbers, dots and underscores" autoCapitalize="none" autoCorrect={false} maxLength={24} />} />
    <Controller control={f.control} name="dateOfBirth" render={({ field: x, fieldState: s }) => <Field label="Date of birth" placeholder="YYYY-MM-DD" value={x.value} onChangeText={(t) => x.onChange(typeDate(t, x.value))} onBlur={x.onBlur} error={s.error?.message} hint="Never shown to anyone. Accounts under 18 start as private." keyboardType="number-pad" maxLength={10} />} />
    {err && <Text accessibilityRole="alert" className="font-sans text-sm text-bad">{err}</Text>}<Button label="Create account" loading={f.formState.isSubmitting} onPress={() => void go()} />
  </AuthScreen>;
}
