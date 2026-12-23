import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, Text } from 'react-native';
import { loginBody, type LoginInput } from '@vybex/validation';
import { Button, Field } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { ApiError, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
export default function Login() {
  const login = useSession((s) => s.login), [err, setErr] = useState<string>(), [need, setNeed] = useState(false), f = useForm<LoginInput>({ resolver: zodResolver(loginBody), defaultValues: { identifier: '', password: '' } });
  const go = f.handleSubmit(async (b) => { setErr(undefined); try { await login(b); const n = useSession.getState().notice; if (n) toast(n); } catch (e) { if (e instanceof ApiError && e.code === 'two_factor_required') { setNeed(true); return; } setErr(errorText(e)); } });
  return <AuthScreen title="Welcome back">
    <Controller control={f.control} name="identifier" render={({ field: x, fieldState: s }) => <Field label="Email or username" value={x.value} onChangeText={x.onChange} error={s.error?.message} autoCapitalize="none" autoCorrect={false} autoComplete="username" keyboardType="email-address" returnKeyType="next" />} />
    <Controller control={f.control} name="password" render={({ field: x, fieldState: s }) => <Field label="Password" value={x.value} onChangeText={x.onChange} error={s.error?.message ?? (need ? undefined : err)} secureTextEntry autoComplete="current-password" onSubmitEditing={() => void go()} returnKeyType="go" />} />
    {need && <Controller control={f.control} name="otp" render={({ field: x }) => <Field label="Login code" value={x.value ?? ''} onChangeText={x.onChange} error={err} hint="From your authenticator app, or one of your backup codes" autoFocus autoCapitalize="none" autoComplete="one-time-code" maxLength={12} onSubmitEditing={() => void go()} />} />}
    <Button label="Log in" loading={f.formState.isSubmitting} onPress={go} /><Pressable accessibilityRole="link" onPress={() => router.push('/forgot')} className="items-center py-2"><Text className="font-semi text-[15px] text-link">Forgot your password?</Text></Pressable>
  </AuthScreen>;
}
