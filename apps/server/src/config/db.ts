import mongoose from 'mongoose';
import { env } from './env.js';
mongoose.set('strictQuery', 'throw');
export async function connectDb() {
  await mongoose.connect(env.MONGO_URL, { serverSelectionTimeoutMS: 5000 });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export const disconnectDb = () => mongoose.disconnect();
export const isDuplicate = (e: unknown): boolean => (e as { code?: number })?.code === 11000;
