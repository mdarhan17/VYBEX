import { model, Schema, Types } from 'mongoose';
import { LIMITS } from '@vybex/shared';
const id = (ref: string) => ({ type: Types.ObjectId, ref, required: true });
const conversationSchema = new Schema({
  type: { type: String, enum: ['direct', 'group'], required: true }, title: { type: String, default: null }, directKey: { type: String },
  createdBy: id('Profile'), lastSeq: { type: Number, default: 0 }, lastMessageId: { type: Types.ObjectId, ref: 'Message', default: null },
}, { timestamps: true });
conversationSchema.index({ directKey: 1 }, { unique: true, partialFilterExpression: { directKey: { $type: 'string' } } });
export const Conversation = model('Conversation', conversationSchema);

/** Read and delivered positions live here, which replaces one receipt document per message per person. */
const memberSchema = new Schema({
  conversationId: id('Conversation'), userId: id('Profile'), role: { type: String, enum: ['member', 'admin'], default: 'member' },
  state: { type: String, enum: ['active', 'request', 'left'], default: 'active' }, lastReadSeq: { type: Number, default: 0 }, lastDeliveredSeq: { type: Number, default: 0 },
  muted: { type: Boolean, default: false }, archived: { type: Boolean, default: false }, activityAt: { type: Date, default: Date.now },
}, { timestamps: true });
memberSchema.index({ conversationId: 1, userId: 1 }, { unique: true });
memberSchema.index({ userId: 1, state: 1, archived: 1, activityAt: -1 });
export const ConversationMember = model('ConversationMember', memberSchema);

const messageSchema = new Schema({
  conversationId: id('Conversation'), senderId: id('Profile'), seq: { type: Number, required: true }, clientId: { type: String, required: true },
  text: { type: String, default: '', maxlength: LIMITS.messageText }, replyToId: { type: Types.ObjectId, ref: 'Message', default: null },
  sharedPostId: { type: Types.ObjectId, ref: 'Post', default: null }, mediaId: { type: Types.ObjectId, ref: 'Media', default: null },
  mediaType: { type: String, enum: ['image', 'video', 'audio', null], default: null }, isSnap: { type: Boolean, default: false }, openedAt: { type: Date, default: null }, fromStory: { type: Boolean, default: false }, deletedAt: { type: Date, default: null }, editedAt: { type: Date, default: null },
}, { timestamps: true });
messageSchema.index({ conversationId: 1, seq: -1 }, { unique: true });
messageSchema.index({ senderId: 1, clientId: 1 }, { unique: true });
export const Message = model('Message', messageSchema);

/** Days are UTC day numbers. The count grows on a day when both people have sent a snap. */
const streakSchema = new Schema({ key: { type: String, required: true, unique: true }, count: { type: Number, default: 0 }, countDay: { type: Number, default: 0 }, days: { type: Map, of: Number, default: {} } }, { timestamps: true });
export const Streak = model('Streak', streakSchema);
