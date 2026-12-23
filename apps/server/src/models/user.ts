import { model, Schema, Types } from 'mongoose';
import { INTERESTS, LIMITS, ROLES } from '@vybex/shared';
const DAY = 86400;

/** Private account data. Never sent to other users. */
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, maxlength: 254 },
  emailVerified: { type: Boolean, default: false },
  passwordHash: { type: String, default: null },
  googleSub: { type: String }, appleSub: { type: String },
  dateOfBirth: { type: Date, required: true },
  role: { type: String, enum: ROLES, default: 'user', index: true },
  status: { type: String, enum: ['active', 'suspended', 'deleting'], default: 'active', index: true },
  suspendedReason: { type: String, default: null },
  deleteAfter: { type: Date, default: null },
  /** Encrypted. `totpPending` becomes `totpSecret` once a first code is confirmed. */
  totpSecret: { type: String, default: null }, totpPending: { type: String, default: null }, totpLast: { type: Number, default: 0 }, backupCodes: { type: [String], default: [] },
  isDemo: { type: Boolean, default: false },
}, { timestamps: true });
userSchema.index({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } });
userSchema.index({ appleSub: 1 }, { unique: true, partialFilterExpression: { appleSub: { $type: 'string' } } });
export const User = model('User', userSchema);

/** Public identity. Shares its _id with User. */
const profileSchema = new Schema({
  _id: { type: Types.ObjectId, required: true },
  username: { type: String, required: true, unique: true, lowercase: true },
  displayName: { type: String, required: true, maxlength: LIMITS.displayName },
  bio: { type: String, default: '', maxlength: LIMITS.bio },
  avatarUrl: { type: String, default: null }, coverUrl: { type: String, default: null },
  links: { type: [String], default: [], validate: (v: string[]) => v.length <= 3 },
  interests: { type: [{ type: String, enum: INTERESTS }], default: [] },
  language: { type: String, default: 'en' }, country: { type: String, default: null },
  isPrivate: { type: Boolean, default: false }, isVerified: { type: Boolean, default: false },
  onboarded: { type: Boolean, default: false }, active: { type: Boolean, default: true },
  privacy: {
    messages: { type: String, enum: ['everyone', 'following', 'none'], default: 'everyone' },
    showActivity: { type: Boolean, default: true }, personalization: { type: Boolean, default: true }, pushEnabled: { type: Boolean, default: false },
  },
  counts: { posts: { type: Number, default: 0 }, followers: { type: Number, default: 0 }, following: { type: Number, default: 0 }, subscribers: { type: Number, default: 0 }, wins: { type: Number, default: 0 } },
  isDemo: { type: Boolean, default: false },
}, { timestamps: true });
profileSchema.index({ displayName: 'text', username: 'text', bio: 'text' }, { weights: { username: 8, displayName: 5, bio: 1 }, language_override: 'textLang', default_language: 'none' });
profileSchema.index({ interests: 1, 'counts.followers': -1 });
export const Profile = model('Profile', profileSchema);

const sessionSchema = new Schema({
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  deviceName: { type: String, default: 'Unknown device' }, lastUsedAt: { type: Date, default: Date.now },
  revokedAt: { type: Date, default: null }, expiresAt: { type: Date, required: true },
}, { timestamps: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model('Session', sessionSchema);

const refreshSchema = new Schema({
  sessionId: { type: Types.ObjectId, ref: 'Session', required: true, index: true },
  hash: { type: String, required: true, unique: true }, usedAt: { type: Date, default: null }, expiresAt: { type: Date, required: true },
}, { timestamps: true });
refreshSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshToken = model('RefreshToken', refreshSchema);

const codeSchema = new Schema({
  userId: { type: Types.ObjectId, required: true }, purpose: { type: String, enum: ['verify_email', 'reset_password'], required: true },
  hash: { type: String, required: true }, attempts: { type: Number, default: 0 }, expiresAt: { type: Date, required: true },
}, { timestamps: true });
codeSchema.index({ userId: 1, purpose: 1 }, { unique: true });
codeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const VerificationCode = model('VerificationCode', codeSchema);

const pushSchema = new Schema({ userId: { type: Types.ObjectId, required: true, index: true }, sessionId: { type: Types.ObjectId, required: true, unique: true }, token: { type: String, required: true, unique: true } }, { timestamps: true });
export const PushToken = model('PushToken', pushSchema);

const pair = { from: { type: Types.ObjectId, ref: 'Profile', required: true }, to: { type: Types.ObjectId, ref: 'Profile', required: true } };
const followSchema = new Schema({ ...pair, status: { type: String, enum: ['active', 'requested'], default: 'active' } }, { timestamps: true });
followSchema.index({ from: 1, to: 1 }, { unique: true });
followSchema.index({ to: 1, status: 1, _id: -1 });
followSchema.index({ from: 1, status: 1, _id: -1 });
export const Follow = model('Follow', followSchema);

const blockSchema = new Schema({ ...pair }, { timestamps: true });
blockSchema.index({ from: 1, to: 1 }, { unique: true }); blockSchema.index({ to: 1 });
export const Block = model('Block', blockSchema);
const muteSchema = new Schema({ ...pair }, { timestamps: true });
muteSchema.index({ from: 1, to: 1 }, { unique: true });
export const Mute = model('Mute', muteSchema);
const closeSchema = new Schema({ ...pair }, { timestamps: true });
closeSchema.index({ from: 1, to: 1 }, { unique: true }); closeSchema.index({ to: 1 });
export const CloseFriend = model('CloseFriend', closeSchema);
const subscriptionSchema = new Schema({ ...pair }, { timestamps: true });
subscriptionSchema.index({ from: 1, to: 1 }, { unique: true }); subscriptionSchema.index({ to: 1 });
export const Subscription = model('Subscription', subscriptionSchema);
export { DAY };
