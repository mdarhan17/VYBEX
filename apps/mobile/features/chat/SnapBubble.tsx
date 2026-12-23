import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X, Zap } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Media, Message } from '@vybex/shared';
import { IconButton } from '@/components/ui';
import { api, errorText, mediaUrl } from '@/services/api';
import { putMessage } from '@/services/messages';
import { toast } from '@/store/ui';
function SnapVideo({ url }: { url: string }) { const p = useVideoPlayer(url, (x) => { x.loop = true; x.play(); }); return <VideoView player={p} style={{ flex: 1 }} contentFit="contain" nativeControls={false} />; }
export function SnapBubble({ message: m, mine }: { message: Message; mine: boolean }) {
  const s = m.snap!, [file, setFile] = useState<Media | null>(null), [busy, setBusy] = useState(false), [left, setLeft] = useState(0), top = useSafeAreaInsets().top, can = !mine && !s.opened;
  const open = async () => { if (!can || busy) return; setBusy(true); try { const f = await api.post<Media>(`/conversations/messages/${m.id}/open`); setFile(f); setLeft(f.type === 'video' ? Math.min(55, Math.ceil((f.durationMs ?? 0) / 1000) + 1) : 10); putMessage({ ...m, snap: { ...s, opened: true } }); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  useEffect(() => { if (!file) return; if (left <= 0) { setFile(null); return; } const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [file, left]);
  return <>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !can, busy }} accessibilityLabel={mine ? (s.opened ? 'Snap, opened' : 'Snap, delivered') : s.opened ? 'Snap, already opened' : 'Open snap'} disabled={!can} onPress={() => void open()} className="flex-row items-center gap-2.5 py-1"><Zap size={20} color={can ? '#FFD34E' : mine ? '#fff' : '#A4A8B8'} fill={can ? '#FFD34E' : 'none'} /><Text className={`font-bold text-base ${mine ? 'text-white' : 'text-text'}`}>{mine ? (s.opened ? 'Snap opened' : 'Snap sent') : s.opened ? 'Snap opened' : busy ? 'Opening' : 'Tap to open snap'}</Text></Pressable>
    <Modal visible={Boolean(file)} animationType="fade" onRequestClose={() => setFile(null)} statusBarTranslucent><View className="flex-1 bg-black">{file && (file.type === 'video' ? <SnapVideo url={mediaUrl(file.url)!} /> : <Image source={mediaUrl(file.url)} cachePolicy="none" accessibilityLabel={`Snap from ${m.sender.displayName}`} style={{ flex: 1 }} contentFit="contain" />)}<View className="absolute left-4 right-3 flex-row items-center justify-between" style={{ top: top + 6 }}><Text className="font-bold text-lg text-white">{left}</Text><IconButton icon={X} color="#fff" label="Close snap" onPress={() => setFile(null)} /></View></View></Modal>
  </>;
}
