import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { COUNTRIES, INTERESTS, LANGUAGES } from '@vybex/shared';
import { updateMeBody } from '@vybex/validation';
import { Avatar, Button, Chip, Field, Header } from '@/components/ui';
import { errorText, type LocalFile, mediaUrl, upload } from '@/services/api';
import { queryClient } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { cap } from '@/utils/format';
import { pickImages } from '@/utils/media';
export default function EditProfile() {
  const me = useSession((s) => s.me)!, update = useSession((s) => s.update), [name, setName] = useState(me.displayName), [bio, setBio] = useState(me.bio), [link, setLink] = useState(me.links[0] ?? ''), [likes, setLikes] = useState(me.interests), [language, setLanguage] = useState(me.language), [country, setCountry] = useState(me.country), [avatar, setAvatar] = useState<LocalFile | null>(null), [cover, setCover] = useState<LocalFile | null>(null), [busy, setBusy] = useState(false);
  const choose = async (set: (f: LocalFile) => void, shape: [number, number]) => { try { const [f] = await pickImages(1, shape); if (f) set(f); } catch (e) { toast(errorText(e), 'error'); } };
  const save = async () => { const url = link.trim() && !/^https?:\/\//i.test(link.trim()) ? `https://${link.trim()}` : link.trim(), body = { displayName: name, bio, links: url ? [url] : [], interests: likes, language, country }, ok = updateMeBody.safeParse(body); if (!ok.success) return toast(ok.error.issues[0]?.path[0] === 'links' ? 'That link does not look right' : ok.error.issues[0]!.message, 'error'); setBusy(true); try { const [a, b] = await Promise.all([avatar ? upload(avatar) : null, cover ? upload(cover) : null]); await update({ ...body, ...(a ? { avatarMediaId: a.id } : {}), ...(b ? { coverMediaId: b.id } : {}) }); void queryClient.invalidateQueries({ queryKey: ['profile'] }); void queryClient.invalidateQueries({ queryKey: ['posts'] }); toast('Changes saved'); router.back(); } catch (e) { toast(errorText(e), 'error'); setBusy(false); } };
  const src = cover?.uri ?? mediaUrl(me.coverUrl);
  return <View className="flex-1 bg-bg"><Header title="Edit profile" right={<Button small className="mr-3" label="Save changes" loading={busy} onPress={() => void save()} />} /><KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Change cover image" onPress={() => void choose(setCover, [16, 7])} className="h-36 items-center justify-center bg-card">{src && <Image source={src} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />}<View className="h-11 w-11 items-center justify-center rounded-full bg-black/55"><Camera size={19} color="#fff" /></View></Pressable>
    <View className="gap-5 px-5"><Pressable accessibilityRole="button" accessibilityLabel="Change profile picture" onPress={() => void choose(setAvatar, [1, 1])} className="-mt-12 self-start rounded-[39px] bg-bg p-1.5">{avatar ? <Image source={avatar.uri} style={{ width: 96, height: 96, borderRadius: 34 }} /> : <Avatar user={me} size={96} />}<View className="absolute bottom-0 right-0 h-9 w-9 items-center justify-center rounded-full border-[3px] border-bg bg-violet"><Camera size={15} color="#fff" /></View></Pressable>
      <Field label="Name" value={name} onChangeText={setName} maxLength={40} /><Field label="Bio" value={bio} onChangeText={setBio} maxLength={160} multiline hint={`${160 - bio.length} characters left`} /><Field label="Link" value={link} onChangeText={setLink} placeholder="yoursite.com" autoCapitalize="none" keyboardType="url" />
      <Text className="font-semi text-sm text-muted">Interests</Text><View className="flex-row flex-wrap gap-2">{INTERESTS.map((i) => <Chip key={i} label={cap(i)} active={likes.includes(i)} onPress={() => setLikes((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i]))} />)}</View>
      <Text className="font-semi text-sm text-muted">Language for captions</Text><View className="flex-row flex-wrap gap-2">{LANGUAGES.map((l) => <Chip key={l.code} label={l.name} active={language === l.code} onPress={() => setLanguage(l.code)} />)}</View>
      <Text className="font-semi text-sm text-muted">Country</Text><View className="flex-row flex-wrap gap-2">{COUNTRIES.map((l) => <Chip key={l.code} label={l.name} active={country === l.code} onPress={() => setCountry(country === l.code ? null : l.code)} />)}</View></View>
  </ScrollView></KeyboardAvoidingView></View>;
}
