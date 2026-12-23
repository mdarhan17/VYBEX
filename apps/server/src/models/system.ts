import { model, Schema, Types } from 'mongoose';
import { REPORT_REASONS } from '@vybex/shared';
const DAY = 86400;
const user = { type: Types.ObjectId, ref: 'Profile', required: true };
const notificationSchema = new Schema({
  userId: user, actorId: { type: Types.ObjectId, ref: 'Profile', default: null },
  type: { type: String, enum: ['like', 'comment', 'reply', 'mention', 'follow', 'follow_request', 'follow_accepted', 'repost', 'quote', 'system', 'remix', 'battle', 'community', 'subscribe'], required: true },
  postId: { type: Types.ObjectId, ref: 'Post', default: null }, text: { type: String, default: null }, readAt: { type: Date, default: null }, dedupeKey: { type: String },
}, { timestamps: true });
notificationSchema.index({ userId: 1, _id: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });
notificationSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * DAY });
export const Notification = model('Notification', notificationSchema);

const reportSchema = new Schema({
  reporterId: user, targetType: { type: String, enum: ['user', 'post', 'comment', 'message'], required: true }, targetId: { type: Types.ObjectId, required: true },
  targetUserId: { type: Types.ObjectId, ref: 'Profile', required: true }, reason: { type: String, enum: REPORT_REASONS, required: true }, details: { type: String, default: '' },
  /** Text of the reported item at report time. This is the only way message text reaches moderators. */
  snapshot: { type: String, default: '' }, mediaId: { type: Types.ObjectId, ref: 'Media', default: null }, status: { type: String, enum: ['open', 'actioned', 'dismissed'], default: 'open' },
}, { timestamps: true });
reportSchema.index({ reporterId: 1, targetType: 1, targetId: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });
reportSchema.index({ status: 1, _id: -1 }); reportSchema.index({ targetId: 1 });
export const Report = model('Report', reportSchema);

const moderationSchema = new Schema({ moderatorId: user, action: { type: String, enum: ['dismiss', 'remove_content', 'suspend_user', 'restore_user'], required: true }, targetType: String, targetId: Types.ObjectId, targetUserId: Types.ObjectId, note: { type: String, default: '' } }, { timestamps: true });
moderationSchema.index({ targetUserId: 1, _id: -1 });
export const ModerationAction = model('ModerationAction', moderationSchema);
const auditSchema = new Schema({ actorId: user, action: { type: String, required: true }, target: { type: String, default: '' }, meta: { type: Schema.Types.Mixed, default: {} } }, { timestamps: true });
auditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * DAY });
export const AuditLog = model('AuditLog', auditSchema);
const flagSchema = new Schema({ key: { type: String, required: true, unique: true }, enabled: { type: Boolean, required: true }, description: { type: String, default: '' } }, { timestamps: true });
export const FeatureFlag = model('FeatureFlag', flagSchema);

const aiConversationSchema = new Schema({ userId: user, title: { type: String, required: true } }, { timestamps: true });
aiConversationSchema.index({ userId: 1, updatedAt: -1 });
export const AIConversation = model('AIConversation', aiConversationSchema);
const aiMessageSchema = new Schema({ conversationId: { type: Types.ObjectId, ref: 'AIConversation', required: true }, role: { type: String, enum: ['user', 'assistant'], required: true }, text: { type: String, required: true }, isMock: { type: Boolean, default: false } }, { timestamps: true });
aiMessageSchema.index({ conversationId: 1, _id: 1 });
export const AIMessage = model('AIMessage', aiMessageSchema);
/** Counts and cost only. Prompts are not stored here. */
const aiUsageSchema = new Schema({ userId: user, feature: { type: String, required: true }, provider: String, modelName: String, inputTokens: { type: Number, default: 0 }, outputTokens: { type: Number, default: 0 }, costUsd: { type: Number, default: 0 }, ok: { type: Boolean, default: true } }, { timestamps: true });
aiUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * DAY });
export const AIUsage = model('AIUsage', aiUsageSchema);
