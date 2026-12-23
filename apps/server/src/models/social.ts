import { model, Schema, Types } from 'mongoose';
import { STORY_REACTIONS } from '@vybex/shared';
const id = (ref: string, required = true) => ({ type: Types.ObjectId, ref, required });
const storySchema = new Schema({ userId: id('Profile'), mediaId: id('Media'), caption: { type: String, default: '' }, audience: { type: String, enum: ['followers', 'close'], default: 'followers' }, expiresAt: { type: Date, required: true }, views: { type: Number, default: 0 } }, { timestamps: true });
storySchema.index({ userId: 1, expiresAt: 1 }); storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
export const Story = model('Story', storySchema);
const storyViewSchema = new Schema({ storyId: id('Story'), userId: id('Profile'), reaction: { type: String, enum: [...STORY_REACTIONS, null], default: null } }, { timestamps: true });
storyViewSchema.index({ storyId: 1, userId: 1 }, { unique: true }); storyViewSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * 86400 });
export const StoryView = model('StoryView', storyViewSchema);

const communitySchema = new Schema({ slug: { type: String, required: true, unique: true }, name: { type: String, required: true, maxlength: 40 }, description: { type: String, default: '' }, rules: { type: [String], default: [] }, isPrivate: { type: Boolean, default: false }, ownerId: id('Profile'), members: { type: Number, default: 0 }, posts: { type: Number, default: 0 }, isDemo: { type: Boolean, default: false } }, { timestamps: true });
communitySchema.index({ members: -1, _id: -1 });
export const Community = model('Community', communitySchema);
const communityMemberSchema = new Schema({ communityId: id('Community'), userId: id('Profile'), role: { type: String, enum: ['owner', 'moderator', 'member'], default: 'member' }, state: { type: String, enum: ['active', 'requested', 'banned'], default: 'active' } }, { timestamps: true });
communityMemberSchema.index({ communityId: 1, userId: 1 }, { unique: true }); communityMemberSchema.index({ userId: 1, state: 1 }); communityMemberSchema.index({ communityId: 1, state: 1, _id: 1 });
export const CommunityMember = model('CommunityMember', communityMemberSchema);

const battleSchema = new Schema({ aId: id('Profile'), bId: id('Profile'), aPost: id('Post'), bPost: id('Post', false), theme: { type: String, required: true }, hours: { type: Number, required: true }, status: { type: String, enum: ['invited', 'open', 'done', 'declined'], default: 'invited' }, endsAt: { type: Date, default: null }, votesA: { type: Number, default: 0 }, votesB: { type: Number, default: 0 }, winner: { type: String, enum: ['a', 'b', 'tie', null], default: null } }, { timestamps: true });
battleSchema.index({ status: 1, _id: -1 }); battleSchema.index({ status: 1, endsAt: 1 });
export const MemeBattle = model('MemeBattle', battleSchema);
const memeVoteSchema = new Schema({ battleId: id('MemeBattle'), userId: id('Profile'), choice: { type: String, enum: ['a', 'b'], required: true } }, { timestamps: true });
memeVoteSchema.index({ battleId: 1, userId: 1 }, { unique: true });
export const MemeVote = model('MemeVote', memeVoteSchema);

const playlistSchema = new Schema({ userId: id('Profile'), title: { type: String, required: true, maxlength: 60 }, isPublic: { type: Boolean, default: true }, items: { type: Number, default: 0 } }, { timestamps: true });
playlistSchema.index({ userId: 1, _id: -1 });
export const Playlist = model('Playlist', playlistSchema);
const playlistItemSchema = new Schema({ playlistId: id('Playlist'), postId: id('Post') }, { timestamps: true });
playlistItemSchema.index({ playlistId: 1, postId: 1 }, { unique: true }); playlistItemSchema.index({ postId: 1 });
export const PlaylistItem = model('PlaylistItem', playlistItemSchema);
const historySchema = new Schema({ userId: id('Profile'), postId: id('Post'), positionMs: { type: Number, default: 0 }, watchedAt: { type: Date, default: Date.now } });
historySchema.index({ userId: 1, postId: 1 }, { unique: true }); historySchema.index({ userId: 1, watchedAt: -1 }); historySchema.index({ watchedAt: 1 }, { expireAfterSeconds: 180 * 86400 });
export const WatchHistory = model('WatchHistory', historySchema);
