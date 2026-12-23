import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Check, ListVideo, Lock, Plus } from 'lucide-react-native';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { Playlist, Profile } from '@vybex/shared';
import { Button, Field, Row, Sheet, Toggle } from '@/components/ui';
import { api, errorText, mediaUrl } from '@/services/api';
import { queryClient } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { count } from '@/utils/format';
const useLists = (username: string | undefined, on = true) => useQuery({ queryKey: ['playlists', username], enabled: on && Boolean(username), queryFn: () => api.get<{ items: Playlist[] }>(`/playlists/of/${username}`) });
export function AddToPlaylist({ postId, onClose }: { postId: string | null; onClose: () => void }) {
  const me = useSession((s) => s.me), q = useLists(me?.username, Boolean(postId)), [name, setName] = useState(''), [pub, setPub] = useState(true), [busy, setBusy] = useState(false), [added, setAdded] = useState<string[]>([]);
  const done = () => void queryClient.invalidateQueries({ queryKey: ['playlists'] }), put = async (id: string) => { try { await api.put(`/playlists/${id}/items/${postId}`, {}); setAdded((a) => [...a, id]); done(); } catch (e) { toast(errorText(e), 'error'); } };
  const make = async () => { setBusy(true); try { const p = await api.post<Playlist>('/playlists', { title: name, isPublic: pub }); setName(''); await put(p.id); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  return <Sheet open={Boolean(postId)} onClose={() => { setAdded([]); onClose(); }} title="Add to playlist"><ScrollView keyboardShouldPersistTaps="handled">{q.data?.items.map((p) => <Row key={p.id} icon={p.isPublic ? ListVideo : Lock} label={p.title} hint={count(p.items, 'video')} disabled={added.includes(p.id)} onPress={() => void put(p.id)} right={added.includes(p.id) ? <Check size={20} color="#22C55E" accessibilityLabel="Added" /> : null} />)}<View className="gap-3 px-5 pb-3 pt-2"><Field label="New playlist" value={name} onChangeText={setName} maxLength={60} /></View><Toggle label="Public" hint="Shown on your profile" value={pub} onChange={setPub} /><View className="px-5 pb-3"><Button label="Create and add" icon={Plus} loading={busy} disabled={!name.trim()} onPress={() => void make()} /></View></ScrollView></Sheet>;
}
/** Subscribe button and playlists above someone's videos. Subscribing is separate from following. */
export function ChannelBar({ profile: p, onChange }: { profile: Profile; onChange: () => void }) {
  const q = useLists(p.username), [busy, setBusy] = useState(false), lists = q.data?.items ?? [], toggle = async () => { setBusy(true); try { await (p.subscribed ? api.del(`/users/${p.id}/subscribe`) : api.post(`/users/${p.id}/subscribe`)); onChange(); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  if (p.isMe && !lists.length) return null;
  return <View className="gap-3 border-b border-line py-3.5">{!p.isMe && <View className="px-4"><Button small className="self-start" kind={p.subscribed ? 'quiet' : 'primary'} loading={busy} label={p.subscribed ? 'Subscribed' : 'Subscribe to videos'} onPress={() => void toggle()} /></View>}{lists.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4">{lists.map((l) => <Pressable key={l.id} accessibilityRole="button" accessibilityLabel={`Playlist ${l.title}, ${count(l.items, 'video')}`} onPress={() => router.push({ pathname: '/playlist/[id]', params: { id: l.id } })} className="w-36"><View className="h-20 items-center justify-center overflow-hidden rounded-2xl bg-card">{l.cover ? <Image source={mediaUrl(l.cover)} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <ListVideo size={24} color="#A4A8B8" />}</View><Text numberOfLines={1} className="pt-1.5 font-semi text-sm text-text">{l.title}</Text><Text className="font-sans text-xs text-muted">{count(l.items, 'video')}{l.isPublic ? '' : ', private'}</Text></Pressable>)}</ScrollView>}</View>;
}
