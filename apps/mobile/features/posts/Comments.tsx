import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Heart, MessageCircle, X } from 'lucide-react-native';
import { type ComponentRef, type ReactElement, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { Comment, Page, Post } from '@vybex/shared';
import { Avatar, Confirm, Empty, Failed, IconButton, Row, Sheet, Skeleton, tap } from '@/components/ui';
import { api, errorText, qs } from '@/services/api';
import { flat, patchPost } from '@/services/cache';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { useTheme } from '@/theme/theme';
import { ago, compact, count } from '@/utils/format';
import { openUser } from './PostCard';
import { ReportSheet } from './ReportSheet';
import { RichText } from './RichText';
interface Reply { id: string; name: string }
function useThread(postId: string, parentId: string | null, enabled = true) { return useInfiniteQuery({ queryKey: ['comments', postId, parentId ?? 'root'], enabled, initialPageParam: null as string | null, queryFn: ({ pageParam }) => api.get<Page<Comment>>(`/posts/${postId}/comments${parentId ? `/${parentId}/replies` : ''}${qs({ cursor: pageParam })}`), getNextPageParam: (p) => p.nextCursor }); }
function Item({ c: x, onReply, onMenu, nested }: { c: Comment; onReply: (r: Reply) => void; onMenu: (c: Comment) => void; nested?: boolean }) {
  const { c } = useTheme(), [open, setOpen] = useState(false), [like, setLike] = useState({ on: x.liked, n: x.likes }), replies = useThread(x.postId, x.id, open);
  const toggle = async () => { tap(); const was = like; setLike({ on: !was.on, n: was.n + (was.on ? -1 : 1) }); try { await (was.on ? api.del(`/comments/${x.id}/like`) : api.post(`/comments/${x.id}/like`)); } catch (e) { setLike(was); toast(errorText(e), 'error'); } };
  return <View className={nested ? 'pl-12' : 'px-4'}><View className="flex-row gap-3 py-2.5">
    <Pressable accessibilityLabel={`${x.author.displayName}'s profile`} disabled={x.deleted} onPress={() => openUser(x.author.username)}><Avatar user={x.deleted ? null : x.author} size={nested ? 26 : 34} /></Pressable>
    <Pressable accessible={false} className="flex-1 gap-0.5" accessibilityHint="Hold for more options" onLongPress={() => { if (!x.deleted) { tap(); onMenu(x); } }}>
      <Text className="font-bold text-[13px] text-text">{x.deleted ? 'Deleted comment' : x.author.displayName}<Text className="font-sans text-muted">  {ago(x.createdAt)}</Text></Text>
      {!x.deleted && <RichText text={x.text} className="text-[15px] leading-[21px]" />}
      <View className="flex-row gap-5">{!x.deleted && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onReply({ id: x.id, name: x.author.username })}><Text className="py-1 font-semi text-[13px] text-muted">Reply</Text></Pressable>}{x.replyCount > 0 && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(!open)}><Text className="py-1 font-semi text-[13px] text-link">{open ? 'Hide replies' : `View ${count(x.replyCount, 'reply', 'replies')}`}</Text></Pressable>}</View>
    </Pressable>
    {!x.deleted && <Pressable accessibilityRole="button" accessibilityLabel={`Like comment, ${like.n}`} accessibilityState={{ selected: like.on }} onPress={toggle} hitSlop={10} className="w-9 items-center gap-0.5 pt-1"><Heart size={17} color={like.on ? c.pink : c.muted} fill={like.on ? c.pink : 'none'} />{like.n > 0 && <Text className="font-sans text-xs text-muted">{compact(like.n)}</Text>}</Pressable>}
  </View>{open && (replies.isPending ? <ActivityIndicator className="my-2" color={c.violet} /> : <>{flat(replies.data).map((r) => <Item key={r.id} c={r} nested onReply={onReply} onMenu={onMenu} />)}{replies.hasNextPage && <Pressable onPress={() => void replies.fetchNextPage()} className="py-2 pl-12"><Text className="font-semi text-[13px] text-link">More replies</Text></Pressable>}</>)}</View>;
}
export function Comments({ post, header, bottom = 0 }: { post: Post; header?: ReactElement; bottom?: number }) {
  const { c, isLight } = useTheme(), me = useSession((s) => s.me), qc = useQueryClient(), q = useThread(post.id, null), [text, setText] = useState(''), [reply, setReply] = useState<Reply | null>(null), [busy, setBusy] = useState(false), [menu, setMenu] = useState<Comment | null>(null), [report, setReport] = useState<string | null>(null), [del, setDel] = useState<Comment | null>(null), input = useRef<ComponentRef<typeof TextInput>>(null);
  const send = async () => { const t = text.trim(); if (!t || busy) return; setBusy(true); try { await api.post(`/posts/${post.id}/comments`, { text: t, parentId: reply?.id }); setText(''); setReply(null); patchPost(post.id, (p) => ({ ...p, counts: { ...p.counts, comments: p.counts.comments + 1 } })); await qc.invalidateQueries({ queryKey: ['comments', post.id] }); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  const remove = async (x: Comment) => { try { await api.del(`/comments/${x.id}`); patchPost(post.id, (p) => ({ ...p, counts: { ...p.counts, comments: Math.max(0, p.counts.comments - 1) } })); await qc.invalidateQueries({ queryKey: ['comments', post.id] }); } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1">
    <FlatList data={flat(q.data)} keyExtractor={(x) => x.id} ListHeaderComponent={header} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" className="flex-1" contentContainerClassName="pb-4" renderItem={({ item }) => <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}><Item c={item} onMenu={setMenu} onReply={(r) => { setReply(r); setText((t) => t || `@${r.name} `); input.current?.focus(); }} /></View>} onEndReached={() => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage(); }}
      ListEmptyComponent={q.isPending ? <View className="gap-4 p-4">{[0, 1, 2].map((i) => <View key={i} className="flex-row gap-3"><Skeleton className="h-9 w-9 rounded-xl" /><Skeleton className="h-9 w-56 rounded-xl" /></View>)}</View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <Empty icon={MessageCircle} title="No comments yet" text="Say the first thing." />} />
    {reply && <View className="flex-row items-center justify-between bg-card pl-4"><Text className="font-sans text-[13px] text-muted">Replying to @{reply.name}</Text><IconButton icon={X} size={16} label="Cancel reply" onPress={() => { setReply(null); setText(''); }} /></View>}
    <View className="flex-row items-end gap-2.5 border-t border-line bg-surface px-3 py-2.5" style={{ paddingBottom: 10 + bottom }}><Avatar user={me} size={36} /><TextInput ref={input} accessibilityLabel="Write a comment" value={text} onChangeText={setText} placeholder="Write a comment" placeholderTextColor={c.muted} keyboardAppearance={isLight ? 'light' : 'dark'} multiline maxLength={1000} style={{ outlineWidth: 0 }} className="max-h-28 min-h-10 flex-1 rounded-[20px] bg-card px-4 py-2.5 font-sans text-[15px] text-text" {...(Platform.OS === 'web' ? { rows: 1 } : {})} /><Pressable accessibilityRole="button" accessibilityLabel="Send comment" disabled={!text.trim() || busy} onPress={send} className={`h-10 w-10 items-center justify-center rounded-full ${text.trim() ? 'bg-violet' : 'bg-card'}`}>{busy ? <ActivityIndicator color="#fff" /> : <ArrowUp size={20} color={text.trim() ? '#fff' : c.muted} />}</Pressable></View>
    <Sheet open={Boolean(menu)} onClose={() => setMenu(null)}>{menu && (menu.isMine || post.viewer.isAuthor) && <Row danger label="Delete comment" onPress={() => { setDel(menu); setMenu(null); }} />}{menu && !menu.isMine && <Row danger label="Report comment" onPress={() => { setReport(menu.id); setMenu(null); }} />}</Sheet>
    <Confirm open={Boolean(del)} onClose={() => setDel(null)} title="Delete this comment?" text="You cannot undo this." action="Delete comment" onConfirm={() => del && void remove(del)} /><ReportSheet target={report ? { type: 'comment', id: report } : null} onClose={() => setReport(null)} />
  </View>;
}
