import { defineConfig } from 'vitest/config';
/** Integration tests use real MongoDB and Redis, in a separate test database. */
export default defineConfig({ test: {
  fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000,
  env: {
    NODE_ENV: 'test', MONGO_URL: process.env.TEST_MONGO_URL ?? 'mongodb://127.0.0.1:27017/vybex_test', REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15',
    JWT_SECRET: 'test-secret-test-secret-test-secret-1234', CODE_SECRET: 'test-code-secret-test-code-secret-1234', STORAGE_DIR: './storage-test', TRUST_PROXY: '1',
    AI_PROVIDER: 'mock', AI_DAILY_REQUESTS_PER_USER: '5', SMTP_URL: '', EXPO_PUSH_ENABLED: 'false', GOOGLE_CLIENT_IDS: '', APPLE_CLIENT_IDS: '',
  },
} });
