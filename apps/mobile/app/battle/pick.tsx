import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Laugh } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { battleBody } from '@vybex/validation';
import { Button, Chip, Empty, Field, Header, Skeleton } from '@/components/ui';
import { useMediaWidth } from '@/features/posts/MediaView';
import { usePosts } from '@/features/posts/PostList';
import { api, errorText, mediaUrl } from '@/services/api';
import { flat, queryClient } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { goBack } from '@/utils/nav';
/** Starts a battle, or answers one when `answer` is set. */
export default function Pick() {
  const { answer, theme: given } = useLocalSearchParams<{ answer?: string; theme?: string }>(), me = useSession((s) => s.me)!, w = useMediaWidth(), tile = (w - 32 - 20) / 3, q = usePosts(['profile', me.username, 'memes'], `/users/by-name/${me.username}/posts`, { tab: 'memes' }), memes = flat(q.data).filter((p) => p.visibility === 'public' && !p.community), [post, setPost] = useState<string | null>(null), [opponent, setOpponent] = useState(''), [theme, setTheme] = useState(''), [hours, setHours] = useState(24), [busy, setBusy] = useState(false);
  const go = async () => { if (!answer) { const p = battleBody.safeParse({ opponent: opponent.replace(/^@/, ''), postId: post, theme, hours }); if (!p.success) return toast(p.error.issues[0]!.message, 'error'); } setBusy(true); try { if (answer) await api.post(`/battles/${answer}/answer`, { postId: post }); else await api.post('/battles', { opponent: opponent.replace(/^@/, ''), postId: post, theme, hours }); void queryClient.invalidateQueries({ queryKey: ['battles'] }); toast(answer ? 'The battle is live' : 'Challenge sent'); goBack('/battle'); } catch (e) { toast(errorText(e), 'error'); setBusy(false); } };
  return <View className="flex-1 bg-bg"><Header title={answer ? 'Pick your meme' : 'New battle'} right={<Button small className="mr-3" label={answer ? 'Start battle' : 'Send challenge'} loading={busy} disabled={!post} onPress={() => void go()} />} /><KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 18, width: w, alignSelf: 'center' }}>{answer ? <Text className="font-black text-2xl text-text">{given}</Text> : <><Field label="Opponent's username" value={opponent} onChangeText={setOpponent} autoCapitalize="none" autoCorrect={false} /><Field label="Theme" placeholder="Monday mornings" value={theme} onChangeText={setTheme} maxLength={60} /><View className="flex-row gap-2">{([[6, '6 hours'], [24, '1 day'], [72, '3 days']] as const).map(([h, l]) => <Chip key={h} label={l} active={hours === h} onPress={() => setHours(h)} />)}</View></>}<Text className="font-semi text-sm text-muted">Your public memes</Text>{q.isPending ? <Skeleton className="h-28 rounded-2xl" /> : memes.length ? <View className="flex-row flex-wrap gap-2.5">{memes.map((p) => <Pressable key={p.id} accessibilityRole="button" accessibilityState={{ selected: post === p.id }} accessibilityLabel={`Choose meme: ${p.altText ?? p.text}`} onPress={() => setPost(p.id)} className={`overflow-hidden rounded-2xl border-[3px] ${post === p.id ? 'border-violet' : 'border-transparent'}`}><Image source={mediaUrl(p.media[0]?.thumbUrl)} style={{ width: tile - 6, height: tile - 6 }} contentFit="cover" /></Pressable>)}</View> : <Empty icon={Laugh} title="You have no memes yet" text="Make one first, then come back." action={{ label: 'Make a meme', onPress: () => router.push('/meme/templates') }} />}</ScrollView></KeyboardAvoidingView></View>;
}
