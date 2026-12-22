import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Post } from '@vybex/shared';
import { tap } from '@/components/ui';
import { api, errorText } from '@/services/api';
import { patchPost } from '@/services/cache';
import { toast } from '@/store/ui';
import { useTheme } from '@/theme/theme';
import { ago, count } from '@/utils/format';
export function Poll({ post }: { post: Post }) {
  const { c } = useTheme(), [busy, setBusy] = useState(false), p = post.poll!; const done = p.closed || Boolean(p.myVote);
  const vote = async (optionId: string) => { tap(); setBusy(true); try { const n = await api.post<Post>(`/posts/${post.id}/vote`, { optionId }); patchPost(post.id, (x) => ({ ...x, poll: n.poll })); } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); } };
  const left = +new Date(p.endsAt) - Date.now();
  return <View className="gap-2">{p.options.map((o) => { const pct = p.totalVotes ? Math.round((o.votes / p.totalVotes) * 100) : 0, mine = p.myVote === o.id; return (
    <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={done ? `${o.text}, ${pct} percent${mine ? ', your vote' : ''}` : `Vote for ${o.text}`} disabled={done || busy} onPress={() => vote(o.id)} className={`h-12 justify-center overflow-hidden rounded-2xl border ${mine ? 'border-violet' : 'border-line'}`}>
      {done && <View className={`absolute bottom-0 left-0 top-0 ${mine ? 'bg-violet/35' : 'bg-card'}`} style={{ width: `${pct}%` }} />}
      <View className="flex-row items-center gap-2 px-4"><Text numberOfLines={1} className="flex-1 font-semi text-[15px] text-text">{o.text}</Text>{mine && <Check size={16} color={c.violet} />}{done && <Text className="font-bold text-sm text-text">{pct}%</Text>}</View>
    </Pressable>); })}<Text className="font-sans text-[13px] text-muted">{count(p.totalVotes, 'vote')}{p.closed ? ', ended' : left < 36e5 ? `, ends in ${Math.max(1, Math.round(left / 60000))}m` : `, ends in ${Math.round(left / 36e5)}h`}{p.closed ? ` ${ago(p.endsAt)} ago` : ''}</Text></View>;
}
