import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FileImage, ImagePlus, Search, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import type { MemeTemplate } from '@vybex/shared';
import { Button, Confirm, Empty, Failed, Field, Header, IconButton, Skeleton } from '@/components/ui';
import { type Draft, editorStart, type Layer, useDrafts } from '@/features/memes/drafts';
import { api, errorText, mediaUrl } from '@/services/api';
import { toast } from '@/store/ui';
import { ago, uid } from '@/utils/format';
import { pickImages } from '@/utils/media';
export default function Templates() {
  const { width } = useWindowDimensions(), W = Math.min(width, 720), cols = W > 560 ? 3 : 2, tile = (W - 32 - (cols - 1) * 12) / cols, [find, setFind] = useState(''), drafts = useDrafts((s) => s.items), remove = useDrafts((s) => s.remove), [del, setDel] = useState<Draft | null>(null);
  const q = useQuery({ queryKey: ['templates'], queryFn: () => api.get<{ items: MemeTemplate[] }>('/feed/memes/templates'), staleTime: 3_600_000 }), s = find.trim().toLowerCase(), list = q.data?.items.filter((t) => !s || t.name.toLowerCase().includes(s) || t.tags.some((x) => x.includes(s)));
  const start = (t: MemeTemplate) => { const layers: Layer[] = t.boxes.map((b) => ({ id: uid(), kind: 'text', value: b.text, x: b.x, y: b.y + (b.y < 0.5 ? 0.05 : 0.03), w: b.w, scale: cols && b.w < 0.6 ? 0.8 : 1, rot: 0, color: '#FFFFFF', outline: true, caps: true })); editorStart.current = { bg: { uri: t.imageUrl, width: t.width, height: t.height, name: t.name, remote: true }, layers }; router.push('/meme/editor'); };
  const own = async () => { try { const [f] = await pickImages(1); if (f) { editorStart.current = { bg: { uri: f.uri, width: f.width, height: f.height, remote: false } }; router.push('/meme/editor'); } } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title="Make a meme" /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 20, width: W, alignSelf: 'center', paddingBottom: 60 }}>
    <Button icon={ImagePlus} label="Use your own photo" kind="quiet" onPress={() => void own()} />
    {drafts.length > 0 && <View className="gap-3"><Text accessibilityRole="header" className="font-bold text-lg text-text">Drafts</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3">{drafts.map((d) => <View key={d.id}><Pressable accessibilityRole="button" accessibilityLabel={`Open draft from ${ago(d.updatedAt)}`} onPress={() => { editorStart.current = { bg: d.bg, layers: d.layers, strokes: d.strokes, draftId: d.id, ai: d.ai }; router.push('/meme/editor'); }}><Image source={d.bg.remote ? mediaUrl(d.bg.uri) : d.bg.uri} style={{ width: 120, height: 120, borderRadius: 20 }} contentFit="cover" /><Text numberOfLines={1} className="mt-1.5 w-[120px] font-sans text-[13px] text-muted">{d.layers.find((l) => l.kind === 'text')?.value || 'No text'}</Text></Pressable><View className="absolute right-1 top-1 rounded-full bg-black/60"><IconButton icon={Trash2} size={16} color="#fff" label="Delete draft" onPress={() => setDel(d)} /></View></View>)}</ScrollView></View>}
    <View className="gap-3"><Text accessibilityRole="header" className="font-bold text-lg text-text">Templates</Text><Field label="Search templates" value={find} onChangeText={setFind} placeholder="work, rain, coffee" />
      {q.isPending ? <View className="flex-row flex-wrap gap-3">{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: tile }}><Skeleton className="h-40 rounded-3xl" /></View>)}</View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : list!.length ? <View className="flex-row flex-wrap gap-3">{list!.map((t) => <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Use template ${t.name}`} onPress={() => start(t)} style={{ width: tile }} className="active:opacity-80"><Image source={mediaUrl(t.imageUrl)} style={{ width: tile, height: tile, borderRadius: 24 }} contentFit="cover" /><Text className="mt-1.5 font-semi text-sm text-text">{t.name}</Text></Pressable>)}</View> : <Empty icon={s ? Search : FileImage} title={s ? 'No template matches' : 'No templates on this server'} text={s ? 'Try another word, or use your own photo.' : 'Run the seed script, or use your own photo.'} />}</View>
  </ScrollView><Confirm open={Boolean(del)} onClose={() => setDel(null)} title="Delete this draft?" text="You cannot undo this." action="Delete draft" onConfirm={() => del && remove(del.id)} /></View>;
}
