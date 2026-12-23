import { router } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import type { Community } from '@vybex/shared';
import { communityBody } from '@vybex/validation';
import { Button, Field, Header, IconButton, Toggle } from '@/components/ui';
import { api, errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
const slugOf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
export default function NewCommunity() {
  const [name, setName] = useState(''), [own, setOwn] = useState<string | null>(null), [description, setDescription] = useState(''), [rules, setRules] = useState<string[]>([]), [isPrivate, setPrivate] = useState(false), [busy, setBusy] = useState(false), slug = own ?? slugOf(name);
  const go = async () => { const p = communityBody.safeParse({ name, slug, description, rules: rules.filter((r) => r.trim()), isPrivate }); if (!p.success) return toast(p.error.issues[0]!.message, 'error'); setBusy(true); try { const c = await api.post<Community>('/communities', p.data); void queryClient.invalidateQueries({ queryKey: ['communities'] }); router.replace({ pathname: '/community/[slug]', params: { slug: c.slug } }); } catch (e) { toast(errorText(e), 'error'); setBusy(false); } };
  return <View className="flex-1 bg-bg"><Header title="New community" right={<Button small className="mr-3" label="Create" loading={busy} disabled={!name.trim()} onPress={() => void go()} />} /><KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}><Field label="Community name" value={name} onChangeText={setName} maxLength={40} autoFocus /><Field label="Address" value={slug} onChangeText={(t) => setOwn(t.toLowerCase())} autoCapitalize="none" maxLength={30} hint="Letters, numbers and dashes. This cannot be changed later." /><Field label="What is it about?" value={description} onChangeText={setDescription} multiline maxLength={300} />{rules.map((r, i) => <View key={i} className="flex-row items-end gap-1"><Field className="flex-1" label={`Rule ${i + 1}`} value={r} maxLength={200} onChangeText={(t) => setRules((a) => a.map((x, j) => (j === i ? t : x)))} /><View className="pb-1"><IconButton icon={X} size={18} label={`Remove rule ${i + 1}`} onPress={() => setRules((a) => a.filter((_, j) => j !== i))} /></View></View>)}{rules.length < 10 && <Button small kind="quiet" icon={Plus} label="Add a rule" className="self-start" onPress={() => setRules((a) => [...a, ''])} />}<View className="-mx-4"><Toggle label="Private community" hint="Only members can see posts, and you approve who joins. This cannot be changed later." value={isPrivate} onChange={setPrivate} /></View></ScrollView></KeyboardAvoidingView></View>;
}
