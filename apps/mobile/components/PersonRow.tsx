import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { FollowState, UserCard } from '@vybex/shared';
import { setFollow } from '@/features/posts/actions';
import { openUser } from '@/features/posts/PostCard';
import { count } from '@/utils/format';
import { Avatar, Button, DemoTag, Name } from './ui';
export interface Person extends UserCard { followState: FollowState; isMe?: boolean; bio?: string; followers?: number }
export function PersonRow({ person: p, onPress }: { person: Person; onPress?: () => void }) {
  const [state, setState] = useState(p.followState), [busy, setBusy] = useState(false);
  const toggle = async () => { setBusy(true); const s = await setFollow(p.id, state === 'none'); if (s) setState(s); setBusy(false); };
  return <View className="flex-row items-center gap-3 pr-4"><Pressable accessibilityRole="button" accessibilityLabel={`${p.displayName}, @${p.username}`} onPress={onPress ?? (() => openUser(p.username))} className="flex-1 flex-row items-center gap-3 py-2.5 pl-4 active:bg-card"><Avatar user={p} size={48} /><View className="flex-1"><View className="flex-row items-center gap-2"><Name user={p} />{p.isDemo && <DemoTag />}</View><Text numberOfLines={1} className="font-sans text-sm text-muted">@{p.username}{p.followers !== undefined ? `  ${count(p.followers, 'follower')}` : ''}</Text>{p.bio ? <Text numberOfLines={1} className="font-sans text-sm text-text">{p.bio}</Text> : null}</View></Pressable>{!p.isMe && !onPress && <Button small loading={busy} kind={state === 'none' ? 'primary' : 'quiet'} label={state === 'following' ? 'Following' : state === 'requested' ? 'Requested' : 'Follow'} onPress={toggle} />}</View>;
}
