export const INTERESTS = [
  'memes', 'technology', 'gaming', 'comedy', 'movies', 'music', 'sports', 'education',
  'travel', 'fashion', 'photography', 'business', 'anime', 'fitness', 'regional',
] as const;
export type Interest = (typeof INTERESTS)[number];

export const MEME_CATEGORIES = [
  'gaming', 'college', 'coding', 'corporate', 'relationship', 'movies', 'regional', 'everyday',
] as const;
export type MemeCategory = (typeof MEME_CATEGORIES)[number];

export const LANGUAGES = [
  { code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'ml', name: 'Malayalam' },
  { code: 'kn', name: 'Kannada' }, { code: 'ta', name: 'Tamil' }, { code: 'te', name: 'Telugu' },
  { code: 'mr', name: 'Marathi' }, { code: 'bn', name: 'Bengali' }, { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' }, { code: 'ar', name: 'Arabic' }, { code: 'pt', name: 'Portuguese' },
] as const;
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];

export const COUNTRIES = [
  { code: 'IN', name: 'India' }, { code: 'US', name: 'United States' }, { code: 'GB', name: 'United Kingdom' },
  { code: 'AE', name: 'United Arab Emirates' }, { code: 'BR', name: 'Brazil' }, { code: 'NG', name: 'Nigeria' },
  { code: 'ID', name: 'Indonesia' }, { code: 'DE', name: 'Germany' }, { code: 'JP', name: 'Japan' }, { code: 'AU', name: 'Australia' },
] as const;

/** A mode re-weights or filters the For You feed. `null` topics means no topic filter. */
export const VYBE_MODES = {
  all: { label: 'Everything', hint: 'Your full mix', topics: null },
  chill: { label: 'Chill', hint: 'Memes and comedy', topics: ['memes', 'comedy'] },
  learn: { label: 'Learn', hint: 'Education and technology', topics: ['education', 'technology', 'business'] },
  social: { label: 'Social', hint: 'People you follow', topics: null },
  gaming: { label: 'Gaming', hint: 'Games and anime', topics: ['gaming', 'anime'] },
  explore: { label: 'Explore', hint: 'Creators you do not follow yet', topics: null },
  music: { label: 'Music', hint: 'Music and entertainment', topics: ['music', 'movies'] },
  local: { label: 'Local', hint: 'Posts from your country', topics: null },
} as const satisfies Record<string, { label: string; hint: string; topics: readonly Interest[] | null }>;
export type VybeMode = keyof typeof VYBE_MODES;

export const POST_KINDS = ['text', 'image', 'video', 'short', 'meme', 'poll'] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const VISIBILITIES = ['public', 'followers'] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'violence', 'nudity', 'misinformation', 'self_harm', 'impersonation', 'copyright', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const ROLES = ['user', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const LIMITS = {
  postText: 2200, commentText: 1000, messageText: 4000, bio: 160, displayName: 40, carousel: 10,
  imageBytes: 12 * 1024 * 1024, videoBytes: 200 * 1024 * 1024, shortSeconds: 180, videoSeconds: 600, minAge: 13,
} as const;

export interface Page<T> { items: T[]; nextCursor: string | null }
export interface ApiErrorBody { error: { code: string; message: string; details?: unknown } }

export interface UserCard {
  id: string; username: string; displayName: string; avatarUrl: string | null;
  isVerified: boolean; isDemo: boolean;
}
export type FollowState = 'none' | 'requested' | 'following';
export interface Profile extends UserCard {
  bio: string; coverUrl: string | null; links: string[]; interests: Interest[]; isPrivate: boolean;
  counts: { posts: number; followers: number; following: number };
  followState: FollowState; followsYou: boolean; isMe: boolean; isBlocked: boolean; isMuted: boolean; canView: boolean;
}
export interface Me extends Profile {
  email: string; emailVerified: boolean; role: Role; onboarded: boolean; language: string; country: string | null;
  privacy: { messages: 'everyone' | 'following' | 'none'; showActivity: boolean; personalization: boolean; pushEnabled: boolean };
}
export interface Media {
  id: string; type: 'image' | 'video'; url: string | null; thumbUrl: string | null;
  width: number; height: number; durationMs: number | null; status: 'processing' | 'ready' | 'failed';
}
export interface PollView { options: { id: string; text: string; votes: number }[]; totalVotes: number; myVote: string | null; endsAt: string; closed: boolean }
export interface Post {
  id: string; kind: PostKind; author: UserCard; text: string; media: Media[]; topics: Interest[];
  memeCategory: MemeCategory | null; hashtags: string[]; visibility: Visibility; aiAssisted: boolean; altText: string | null;
  poll: PollView | null; quoteOf: Post | null; quoteUnavailable: boolean; repostedBy: UserCard | null;
  counts: { likes: number; comments: number; reposts: number; bookmarks: number; views: number };
  viewer: { liked: boolean; bookmarked: boolean; reposted: boolean; isAuthor: boolean; followState: FollowState };
  editedAt: string | null; createdAt: string; isDemo: boolean;
}
export interface Comment {
  id: string; postId: string; parentId: string | null; author: UserCard; text: string; likes: number; liked: boolean;
  replyCount: number; deleted: boolean; createdAt: string; isMine: boolean;
}
export interface Message {
  id: string; clientId: string; conversationId: string; seq: number; sender: UserCard; text: string;
  replyTo: { id: string; text: string; senderName: string } | null; sharedPost: Post | null;
  deleted: boolean; editedAt: string | null; createdAt: string;
}
export interface ConversationMember extends UserCard { role: 'member' | 'admin'; lastReadSeq: number; lastDeliveredSeq: number; online: boolean }
export interface Conversation {
  id: string; type: 'direct' | 'group'; title: string; avatarUrl: string | null; members: ConversationMember[];
  lastMessage: Message | null; unread: number; muted: boolean; archived: boolean; request: boolean; updatedAt: string;
}
export interface AppNotification {
  id: string; type: 'like' | 'comment' | 'reply' | 'mention' | 'follow' | 'follow_request' | 'follow_accepted' | 'repost' | 'quote' | 'system';
  actor: UserCard | null; postId: string | null; text: string | null; read: boolean; createdAt: string;
}
export interface Trend { tag: string; score: number; posts: number; people: number; rank: number; isDemo: boolean }
export interface MemeTemplate { id: string; name: string; imageUrl: string; width: number; height: number; tags: string[]; boxes: { x: number; y: number; w: number; text: string }[] }
export interface AiResult<T> { result: T; provider: string; model: string; isMock: boolean; remainingToday: number }
export interface CaptionSuggestion { top: string; bottom: string }
export interface AiChatMessage { id: string; role: 'user' | 'assistant'; text: string; isMock: boolean; createdAt: string }
export interface PublicConfig {
  isDevelopment: boolean;
  auth: { google: boolean; apple: boolean; phone: boolean; emailDelivery: 'smtp' | 'dev' };
  ai: { enabled: boolean; provider: string; isMock: boolean };
  push: boolean; features: Record<string, boolean>;
}

/** Socket.IO contract shared by server and app. */
export interface ServerToClient {
  'message:new': (m: Message) => void;
  'message:updated': (m: Message) => void;
  'conversation:updated': (p: { conversationId: string }) => void;
  'receipt': (p: { conversationId: string; userId: string; lastReadSeq: number; lastDeliveredSeq: number }) => void;
  'typing': (p: { conversationId: string; userId: string; typing: boolean }) => void;
  'presence': (p: { userId: string; online: boolean }) => void;
  'notification:new': (n: AppNotification) => void;
  'media:status': (m: Media) => void;
}
export interface ClientToServer {
  'typing': (p: { conversationId: string; typing: boolean }) => void;
  'conversation:delivered': (p: { conversationId: string; seq: number }) => void;
}

export const extractHashtags = (text: string): string[] =>
  [...new Set([...text.matchAll(/(?:^|[^\p{L}\p{N}_&])#([\p{L}\p{N}\p{M}_]{2,40})/gu)].map((m) => m[1]!.toLowerCase()))].filter((t) => !/^\d+$/.test(t)).slice(0, 15);
export const extractMentions = (text: string): string[] =>
  [...new Set([...text.matchAll(/(?:^|[^\w@])@([a-z0-9_.]{3,24})/gi)].map((m) => m[1]!.toLowerCase().replace(/\.+$/, '')))].slice(0, 15);
export const ageOn = (dob: Date, now = new Date()): number => {
  let a = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) a--;
  return a;
};
