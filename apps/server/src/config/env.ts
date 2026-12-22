import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

for (const p of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) if (existsSync(p)) config({ path: p, quiet: true });

const blank = (v: unknown) => (v === '' ? undefined : v);
const opt = z.preprocess(blank, z.string().optional());
const num = (d: number) => z.preprocess(blank, z.coerce.number().default(d));
const bool = (d: boolean) => z.preprocess((v) => (v === undefined || v === '' ? d : v === 'true' || v === '1' || v === true), z.boolean());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: num(4000),
  LOG_LEVEL: z.preprocess(blank, z.string().default('info')),
  MONGO_URL: z.preprocess(blank, z.string().default('mongodb://127.0.0.1:27017/vybex')),
  REDIS_URL: z.preprocess(blank, z.string().default('redis://127.0.0.1:6379')),
  RUN_WORKER: bool(true),
  TRUST_PROXY: num(0),
  CORS_ORIGINS: z.preprocess(blank, z.string().default('http://localhost:5173,http://localhost:8081')),
  JWT_SECRET: z.string({ error: 'JWT_SECRET is missing. Run "npm run setup" to create a .env file.' }).min(32),
  CODE_SECRET: z.string({ error: 'CODE_SECRET is missing. Run "npm run setup" to create a .env file.' }).min(32),
  ACCESS_TTL_MIN: num(15),
  REFRESH_TTL_DAYS: num(30),
  STORAGE_DRIVER: z.preprocess(blank, z.enum(['local', 's3']).default('local')),
  STORAGE_DIR: z.preprocess(blank, z.string().default('./storage')),
  S3_BUCKET: opt, S3_REGION: opt, S3_ENDPOINT: opt, S3_ACCESS_KEY_ID: opt, S3_SECRET_ACCESS_KEY: opt, S3_PUBLIC_URL: opt,
  SMTP_URL: opt, MAIL_FROM: z.preprocess(blank, z.string().default('VYBEX <no-reply@localhost>')),
  GOOGLE_CLIENT_IDS: opt, APPLE_CLIENT_IDS: opt,
  EXPO_PUSH_ENABLED: bool(false), EXPO_ACCESS_TOKEN: opt,
  AI_PROVIDER: z.preprocess(blank, z.enum(['mock', 'anthropic', 'openai', 'ollama', 'off']).default('mock')),
  ANTHROPIC_API_KEY: opt, ANTHROPIC_MODEL: z.preprocess(blank, z.string().default('claude-haiku-5-5')),
  OPENAI_API_KEY: opt, OPENAI_MODEL: opt,
  OLLAMA_URL: z.preprocess(blank, z.string().default('http://127.0.0.1:11434')), OLLAMA_MODEL: opt,
  AI_DAILY_REQUESTS_PER_USER: num(40), AI_DAILY_BUDGET_USD: num(5),
  AI_INPUT_USD_PER_MTOK: num(0), AI_OUTPUT_USD_PER_MTOK: num(0),
}).superRefine((e, ctx) => {
  const need = (cond: boolean, message: string) => { if (cond) ctx.addIssue({ code: 'custom', message }); };
  need(e.AI_PROVIDER === 'anthropic' && !e.ANTHROPIC_API_KEY, 'AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY');
  need(e.AI_PROVIDER === 'openai' && !(e.OPENAI_API_KEY && e.OPENAI_MODEL), 'AI_PROVIDER=openai needs OPENAI_API_KEY and OPENAI_MODEL');
  need(e.AI_PROVIDER === 'ollama' && !e.OLLAMA_MODEL, 'AI_PROVIDER=ollama needs OLLAMA_MODEL');
  need(['anthropic', 'openai'].includes(e.AI_PROVIDER) && !(e.AI_INPUT_USD_PER_MTOK > 0 && e.AI_OUTPUT_USD_PER_MTOK > 0),
    'Paid AI providers need AI_INPUT_USD_PER_MTOK and AI_OUTPUT_USD_PER_MTOK, otherwise the daily budget cannot be enforced');
  need(e.STORAGE_DRIVER === 's3' && !(e.S3_BUCKET && e.S3_REGION && e.S3_PUBLIC_URL), 'STORAGE_DRIVER=s3 needs S3_BUCKET, S3_REGION and S3_PUBLIC_URL');
  need(e.NODE_ENV === 'production' && !e.SMTP_URL, 'Production needs SMTP_URL, because verification codes are only shown in development');
  need(e.NODE_ENV === 'production' && e.AI_PROVIDER === 'mock', 'The mock AI provider is for development only. Use a real provider or AI_PROVIDER=off');
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:\n' + parsed.error.issues.map((i) => ` - ${i.path.join('.') || 'config'}: ${i.message}`).join('\n'));
  process.exit(1);
}
export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const list = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
