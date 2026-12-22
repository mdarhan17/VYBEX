import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import type { FollowState, Post, ReportReason } from '@vybex/shared';
import { api, errorText } from '@/services/api';
import { patchAuthor, patchPost, queryClient } from '@/services/cache';
import { toast } from '@/store/ui';
import { tap } from '@/components/ui';
const inflight = new Set<string>();
/** Shows the change at once, then puts it back if the server refuses. One request per post and action at a time. */
async function optimistic(key: string, apply: () => void, undo: () => void, send: () => Promise<unknown>) {
  if (inflight.has(key)) return; inflight.add(key); apply();
  try { await send(); } catch (e) { undo(); toast(errorText(e), 'error'); } finally { inflight.delete(key); }
}
const flip = (p: Post, field: 'liked' | 'bookmarked' | 'reposted', on: boolean): Post => { const c = ({ liked: 'likes', bookmarked: 'bookmarks', reposted: 'reposts' } as const)[field]; return p.viewer[field] === on ? p : { ...p, viewer: { ...p.viewer, [field]: on }, counts: { ...p.counts, [c]: Math.max(0, p.counts[c] + (field === 'bookmarked' && !p.viewer.isAuthor ? 0 : on ? 1 : -1)) } }; };
function toggle(p: Post, field: 'liked' | 'bookmarked' | 'reposted', path: string, on = !p.viewer[field]) {
  tap(); return optimistic(`${field}:${p.id}`, () => patchPost(p.id, (x) => flip(x, field, on)), () => patchPost(p.id, (x) => flip(x, field, !on)), () => (on ? api.post(`/posts/${p.id}/${path}`) : api.del(`/posts/${p.id}/${path}`)));
}
export const toggleLike = (p: Post, on?: boolean) => { if (on && p.viewer.liked) return; void toggle(p, 'liked', 'like', on); };
export const toggleSave = (p: Post) => { void toggle(p, 'bookmarked', 'bookmark'); toast(p.viewer.bookmarked ? 'Removed from saved' : 'Saved'); };
export const toggleRepost = (p: Post) => toggle(p, 'reposted', 'repost').then(() => queryClient.invalidateQueries({ queryKey: ['posts', 'feed', 'following'] }));
export const viewed = (id: string) => { void api.post(`/posts/${id}/view`).catch(() => undefined); };
export async function setFollow(userId: string, on: boolean): Promise<FollowState | null> {
  tap(); const paint = (s: FollowState) => patchAuthor(userId, (p) => ({ ...p, viewer: { ...p.viewer, followState: s } }));
  paint(on ? 'following' : 'none');
  try { const { followState } = await (on ? api.post<{ followState: FollowState }>(`/users/${userId}/follow`) : api.del<{ followState: FollowState }>(`/users/${userId}/follow`)); paint(followState); if (followState === 'requested') toast('Follow request sent'); for (const k of ['profile', 'follows']) void queryClient.invalidateQueries({ queryKey: [k] }); void queryClient.invalidateQueries({ queryKey: ['posts', 'feed', 'following'] }); return followState; }
  catch (e) { paint(on ? 'none' : 'following'); toast(errorText(e), 'error'); return null; }
}
const refetchLists = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['posts'] }), queryClient.invalidateQueries({ queryKey: ['profile'] }), queryClient.invalidateQueries({ queryKey: ['restricted'] })]);
export async function hidePost(p: Post) { try { await api.post(`/posts/${p.id}/hide`); patchPost(p.id, () => null); toast('You will see less like this'); } catch (e) { toast(errorText(e), 'error'); } }
export async function deletePost(p: Post) { try { await api.del(`/posts/${p.id}`); patchPost(p.id, () => null); void queryClient.invalidateQueries({ queryKey: ['profile'] }); toast('Post deleted'); return true; } catch (e) { toast(errorText(e), 'error'); return false; } }
export async function restrict(user: { id: string; displayName: string }, what: 'block' | 'mute', on: boolean) { try { await (on ? api.post(`/users/${user.id}/${what}`) : api.del(`/users/${user.id}/${what}`)); if (on) patchAuthor(user.id, () => null); await refetchLists(); toast(`${user.displayName} is ${on ? '' : 'no longer '}${what === 'block' ? 'blocked' : 'muted'}`); } catch (e) { toast(errorText(e), 'error'); } }
export async function sendReport(targetType: 'user' | 'post' | 'comment' | 'message', targetId: string, reason: ReportReason, details: string) { try { await api.post('/reports', { targetType, targetId, reason, details }); toast('Reported. A moderator will look at it.'); return true; } catch (e) { toast(errorText(e), 'error'); return false; } }
export const postLink = (id: string) => Linking.createURL(`/post/${id}`);
export async function sharePost(p: Post) {
  const url = postLink(p.id), message = `${p.author.displayName} on VYBEX${p.text ? `: ${p.text.slice(0, 120)}` : ''}\n${url}`;
  try { if (Platform.OS === 'web') { await Clipboard.setStringAsync(url); toast('Link copied'); } else { const r = await Share.share({ message }); if (r.action !== Share.sharedAction) return; } void api.post(`/posts/${p.id}/share`).catch(() => undefined); } catch { toast('Sharing did not work', 'error'); }
}
