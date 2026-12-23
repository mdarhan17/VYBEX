import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Camera, ImagePlus, Video, X } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LIMITS } from '@vybex/shared';
import { Avatar, Button, Header, IconButton } from '@/components/ui';
import { useConversations } from '@/features/chat/useConversations';
import { errorText, type LocalFile } from '@/services/api';
import { flat } from '@/services/cache';
import { useOutbox } from '@/store/outbox';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { uid } from '@/utils/format';
import { captureWithCamera, pickImages } from '@/utils/media';
import { goBack } from '@/utils/nav';
export default function NewSnap() {
  const { to } = useLocalSearchParams<{ to?: string }>(), me = useSession((s) => s.me), q = useConversations('inbox'), [file, setFile] = useState<LocalFile | null>(null), [sent, setSent] = useState<string[]>([]), people = flat(q.data).filter((c) => c.type === 'direct' && (!to || c.id === to));
  const get = async (f: () => Promise<LocalFile | null | undefined>) => { try { const x = await f(); if (x) setFile(x); } catch (e) { toast(errorText(e), 'error'); } };
  const send = (id: string) => { if (!file) return; useOutbox.getState().add({ clientId: uid(), conversationId: id, text: '', photo: file, purpose: 'snap', snap: true }); setSent((s) => [...s, id]); if (to) goBack(); };
  return <View className="flex-1 bg-bg"><Header title="New snap" /><ScrollView contentContainerStyle={{ padding: 16, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    {!file ? <View className="gap-3"><Button icon={Camera} label="Take photo" onPress={() => void get(() => captureWithCamera('image'))} /><Button icon={Video} kind="quiet" label="Record video" onPress={() => void get(() => captureWithCamera('video', LIMITS.storySeconds))} /><Button icon={ImagePlus} kind="quiet" label="Choose photo" onPress={() => void get(async () => (await pickImages(1))[0])} /></View>
      : <><View className="items-center">{file.type === 'image' ? <Image source={file.uri} style={{ width: 220, height: 300, borderRadius: 28, backgroundColor: '#000' }} contentFit="contain" /> : <View className="h-44 w-56 items-center justify-center gap-2 rounded-3xl bg-card"><Video size={30} color="#8B5CF6" /><Text className="font-semi text-text">Video ready</Text></View>}<IconButton icon={X} label="Remove file" onPress={() => { setFile(null); setSent([]); }} /></View>
        {people.map((c) => { const o = c.members.find((m) => m.id !== me?.id), done = sent.includes(c.id); return <View key={c.id} className="flex-row items-center gap-3"><Avatar user={o ?? null} size={44} /><Text numberOfLines={1} className="flex-1 font-bold text-[15px] text-text">{c.title}</Text><Button small kind={done ? 'quiet' : 'primary'} disabled={done} label={done ? 'Sent' : 'Send snap'} onPress={() => send(c.id)} /></View>; })}{!q.isPending && !people.length && <Text className="text-center font-sans text-[15px] text-muted">Start a chat with someone first, then you can send them snaps.</Text>}</>}
    <Text className="font-sans text-[13px] leading-5 text-muted">A snap opens once and is then deleted from VYBEX. We cannot stop or detect every screenshot, so only send what you are fine with someone keeping. When you both send a snap on the same day, your streak grows.</Text>
  </ScrollView></View>;
}
