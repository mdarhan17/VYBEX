import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Share2, SquarePen, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Conversation, Page, Post } from '@vybex/shared';
import { Avatar, Button, Row, Skeleton } from '@/components/ui';
import { api, qs } from '@/services/api';
import { flat } from '@/services/cache';
import { useOutbox } from '@/store/outbox';
import { useSession } from '@/store/session';
import { uid } from '@/utils/format';
import { sharePost } from './actions';
/** Sends a post into a chat, or out of VYBEX. People in the chat only see the post if they are allowed to. */
export function SendTo({ post, onClose }: { post: Post; onClose: () => void }) {
  const me = useSession((s) => s.me), [sent, setSent] = useState<string[]>([]), q = useInfiniteQuery({ queryKey: ['conversations', 'inbox'], initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Conversation>>(`/conversations${qs({ box: 'inbox', cursor: pageParam })}`), getNextPageParam: (p) => p.nextCursor });
  const send = (id: string) => { useOutbox.getState().add({ clientId: uid(), conversationId: id, text: '', sharedPostId: post.id }); void api.post(`/posts/${post.id}/share`).catch(() => undefined); setSent((s) => [...s, id]); };
  return <ScrollView><Row icon={Share2} label="Share outside VYBEX" onPress={() => { onClose(); void sharePost(post); }} /><Row icon={SquarePen} label="Start a new chat" onPress={() => { onClose(); router.push('/messages/new'); }} />
    {q.isPending ? <View className="p-5"><Skeleton className="h-11 rounded-2xl" /></View> : flat(q.data).map((c) => { const other = c.members.find((m) => m.id !== me?.id), done = sent.includes(c.id); return <View key={c.id} className="flex-row items-center gap-3 px-5 py-2">{c.type === 'group' ? <View className="h-11 w-11 items-center justify-center rounded-2xl bg-card"><UsersRound size={20} color="#22D3EE" /></View> : <Avatar user={other ?? null} size={44} />}<Text numberOfLines={1} className="flex-1 font-bold text-[15px] text-text">{c.title}</Text><Button small kind={done ? 'quiet' : 'primary'} label={done ? 'Sent' : `Send to ${c.title.split(' ')[0]}`} disabled={done} onPress={() => send(c.id)} /></View>; })}</ScrollView>;
}
