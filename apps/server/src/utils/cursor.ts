import { Types } from 'mongoose';
import { badRequest } from './errors.js';
export const oid = (s: string) => new Types.ObjectId(s);
/** Newest-first pagination on _id. */
export const before = (cursor?: string) => {
  if (!cursor) return {};
  if (!/^[0-9a-f]{24}$/i.test(cursor)) throw badRequest('Invalid cursor');
  return { _id: { $lt: oid(cursor) } };
};
export const after = (cursor?: string) => {
  if (!cursor) return {};
  if (!/^[0-9a-f]{24}$/i.test(cursor)) throw badRequest('Invalid cursor');
  return { _id: { $gt: oid(cursor) } };
};
export function paginate<T extends { _id: unknown }>(rows: T[], limit: number) {
  const more = rows.length > limit;
  const page = more ? rows.slice(0, limit) : rows;
  return { rows: page, nextCursor: more ? String(page[page.length - 1]!._id) : null };
}
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
