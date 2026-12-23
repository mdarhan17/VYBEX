import { Block, CommunityMember, Follow, Mute, Profile } from '../models/index.js';
import type { FollowState } from '@vybex/shared';
import { notFound } from '../utils/errors.js';

export interface Viewer { id: string | null; blocked: Set<string>; muted: Set<string>; following: Set<string>; requested: Set<string>; communities: Set<string> }
/** Everything needed to decide what one person may see. Loaded once per request. */
export async function loadViewer(id: string | null): Promise<Viewer> {
  if (!id) return { id: null, blocked: new Set(), muted: new Set(), following: new Set(), requested: new Set(), communities: new Set() };
  const [blocks, mutes, follows, groups] = await Promise.all([
    Block.find({ $or: [{ from: id }, { to: id }] }, 'from to').lean(), Mute.find({ from: id }, 'to').lean(), Follow.find({ from: id }, 'to status').lean(), CommunityMember.find({ userId: id, state: 'active' }, 'communityId').lean(),
  ]);
  return {
    id, blocked: new Set(blocks.map((b) => (String(b.from) === id ? String(b.to) : String(b.from)))), muted: new Set(mutes.map((m) => String(m.to))),
    following: new Set(follows.filter((f) => f.status === 'active').map((f) => String(f.to))), requested: new Set(follows.filter((f) => f.status === 'requested').map((f) => String(f.to))), communities: new Set(groups.map((g) => String(g.communityId))),
  };
}
export const followState = (v: Viewer, id: string): FollowState => (v.following.has(id) ? 'following' : v.requested.has(id) ? 'requested' : 'none');
export interface PostAccess { authorId: unknown; audience: string; status: string; hidden: boolean; communityId?: unknown }
export function canSee(p: PostAccess, v: Viewer): boolean {
  const a = String(p.authorId);
  if (p.status === 'removed') return false;
  if (a === v.id) return true;
  return p.status === 'active' && !p.hidden && !v.blocked.has(a) && (p.audience === 'public' || (p.audience === 'community' ? v.communities.has(String(p.communityId)) : v.following.has(a)));
}
export const isBlockedPair = async (a: string, b: string) => Boolean(await Block.exists({ $or: [{ from: a, to: b }, { from: b, to: a }] }));
export async function activeProfile(id: string) {
  const p = await Profile.findOne({ _id: id, active: true }).lean();
  if (!p) throw notFound('This account is not available');
  return p;
}
