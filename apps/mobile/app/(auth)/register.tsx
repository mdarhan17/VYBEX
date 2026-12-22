import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';
import { registerBody, type RegisterInput, username as usernameRule } from '@vybex/validation';
import { Button, Field } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { api, ApiError, errorText } from '@/services/api';
import { useSession } from '@/store/session';
const dob = (t: string, old: string) => { if (t.length < old.length) return t; const d = t.replace(/\D/g, '').slice(0, 8); return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join('-'); };
export default function Register() {
  const register = useSession((s) => s.register), [err, setErr] = useState<string>(), f = useForm<RegisterInput>({ resolver: zodResolver(registerBody), mode: 'onTouched', defaultValues: { email: '', password: '', username: '', displayName: '', dateOfBirth: '' } });
  const name = useWatch({ control: f.control, name: 'username' }), [q, setQ] = useState(''); useEffect(() => { const t = setTimeout(() => setQ(usernameRule.safeParse(name).data ?? ''), 350); return () => clearTimeout(t); }, [name]);
  const free = useQuery({ queryKey: ['username', q], enabled: Boolean(q), queryFn: () => api.get<{ available: boolean }>(`/auth/username/${encodeURIComponent(q)}`) }), current = q && q === name.trim().toLowerCase();
  const go = f.handleSubmit(async (b) => { setErr(undefined); try { await register(b); } catch (e) { if (e instanceof ApiError && e.code === 'username_taken') f.setError('username', { message: e.message }); else if (e instanceof ApiError && e.code === 'email_taken') f.setError('email', { message: e.message }); else setErr(errorText(e)); } });
  return <AuthScreen title="Create your account">
    <Controller control={f.control} name="displayName" render={({ field: x, fieldState: s }) => <Field label="Name" value={x.value} onChangeText={x.onChange} onBlur={x.onBlur} error={s.error?.message} autoComplete="name" maxLength={40} />} />
    <Controller control={f.control} name="username" render={({ field: x, fieldState: s }) => <Field label="Username" value={x.value} onChangeText={(t) => x.onChange(t.toLowerCase().replace(/\s/g, ''))} onBlur={x.onBlur} error={s.error?.message ?? (current && free.data && !free.data.available ? 'That username is taken' : undefined)} hint={current && free.data?.available ? `@${q} is free` : 'Letters, numbers, dots and underscores'} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" maxLength={24} />} />
    <Controller control={f.control} name="email" render={({ field: x, fieldState: s }) => <Field label="Email" value={x.value} onChangeText={x.onChange} onBlur={x.onBlur} error={s.error?.message} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />} />
    <Controller control={f.control} name="password" render={({ field: x, fieldState: s }) => <Field label="Password" value={x.value} onChangeText={x.onChange} onBlur={x.onBlur} error={s.error?.message} hint="At least 10 characters, with a letter and a number" secureTextEntry autoComplete="new-password" />} />
    <Controller control={f.control} name="dateOfBirth" render={({ field: x, fieldState: s }) => <Field label="Date of birth" placeholder="YYYY-MM-DD" value={x.value} onChangeText={(t) => x.onChange(dob(t, x.value))} onBlur={x.onBlur} error={s.error?.message} hint="Never shown to anyone. Accounts under 18 start as private." keyboardType="number-pad" maxLength={10} />} />
    {err && <View accessibilityRole="alert"><Text className="font-sans text-sm text-bad">{err}</Text></View>}<Button label="Create account" loading={f.formState.isSubmitting} onPress={go} />
  </AuthScreen>;
}
