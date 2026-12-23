import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Camera, ImagePlus, Paintbrush, Star, Video, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { LIMITS } from '@vybex/shared';
import { Button, Field, Header, IconButton, Toggle } from '@/components/ui';
import { editorStart } from '@/features/memes/drafts';
import { handoff } from '@/features/memes/handoff';
import { api, errorText, type LocalFile, upload } from '@/services/api';
import { queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
import { captureWithCamera, pickImages, pickVideo } from '@/utils/media';
import { goBack } from '@/utils/nav';
export default function NewStory() {
  const [file, setFile] = useState<LocalFile | null>(() => handoff.take()?.file ?? null), [caption, setCaption] = useState(''), [close, setClose] = useState(false), [p, setP] = useState<number | null>(null);
  const get = async (f: () => Promise<LocalFile | null | undefined>) => { try { const x = await f(); if (!x) return; if (x.type === 'video' && (x.durationMs ?? 0) > LIMITS.storySeconds * 1000 + 500) return toast(`Choose a video of up to ${LIMITS.storySeconds} seconds`, 'error'); setFile(x); } catch (e) { toast(errorText(e), 'error'); } };
  const share = async () => { if (!file) return; setP(0); try { const m = await upload(file, setP, 'story'); await api.post('/stories', { mediaId: m.id, caption, audience: close ? 'close' : 'followers' }); void queryClient.invalidateQueries({ queryKey: ['stories'] }); toast(m.type === 'video' ? 'Uploaded. It shows up when processing is done.' : 'Story shared'); goBack(); } catch (e) { toast(errorText(e), 'error'); setP(null); } };
  return <View className="flex-1 bg-bg"><Header title="New story" right={<Button small className="mr-3" label="Share story" loading={p !== null} disabled={!file} onPress={() => void share()} />} />{p !== null && <View className="h-1 bg-card"><View className="h-1 bg-violet" style={{ width: `${p * 100}%` }} /></View>}<KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    {file ? <View className="items-center">{file.type === 'image' ? <Image source={file.uri} style={{ width: 260, height: 400, borderRadius: 28, backgroundColor: '#000' }} contentFit="contain" /> : <View className="h-64 w-64 items-center justify-center gap-2 rounded-3xl bg-card"><Video size={32} color="#8B5CF6" /><Text className="font-semi text-text">Video ready</Text></View>}<View className="mt-3 flex-row gap-2">{file.type === 'image' && <Button small kind="quiet" icon={Paintbrush} label="Add text or stickers" onPress={() => { editorStart.current = { bg: { uri: file.uri, width: file.width || 1080, height: file.height || 1080, remote: false }, target: 'story' }; router.replace('/meme/editor'); }} />}<IconButton icon={X} label="Remove file" onPress={() => setFile(null)} /></View></View>
      : <View className="gap-3"><Button icon={Camera} label="Take photo" onPress={() => void get(() => captureWithCamera('image'))} /><Button icon={Video} kind="quiet" label="Record video" onPress={() => void get(() => captureWithCamera('video', LIMITS.storySeconds))} /><Button icon={ImagePlus} kind="quiet" label="Choose photo" onPress={() => void get(async () => (await pickImages(1))[0])} /><Button icon={Video} kind="quiet" label="Choose video" onPress={() => void get(() => pickVideo(LIMITS.storySeconds))} /></View>}
    <Field label="Caption (optional)" value={caption} onChangeText={setCaption} maxLength={200} /><View className="-mx-4"><Toggle label="Close friends only" hint={close ? 'Choose them in Settings, under Close friends' : 'Your followers can see this story'} value={close} onChange={setClose} /></View><View className="flex-row gap-2.5"><Star size={16} color="#A4A8B8" /><Text className="flex-1 font-sans text-[13px] leading-5 text-muted">Stories are deleted after 24 hours. VYBEX cannot stop people from taking a screenshot.</Text></View>
  </ScrollView></KeyboardAvoidingView></View>;
}
