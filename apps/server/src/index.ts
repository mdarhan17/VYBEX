import { createServer } from 'node:http';
import { createApp } from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis, redis } from './config/redis.js';
import { closeQueues } from './jobs/queues.js';
import { startWorkers } from './jobs/worker.js';
import { ensureFlags } from './services/flags.js';
import { createSockets } from './sockets/index.js';
try { await connectDb(); } catch (e) { logger.fatal(`Could not connect to MongoDB at ${env.MONGO_URL.replace(/\/\/.*@/, '//***@')}. Start it with "npm run infra:up". (${(e as Error).message})`); process.exit(1); }
try { await redis.ping(); } catch { logger.fatal('Could not connect to Redis. Start it with "npm run infra:up".'); process.exit(1); }
await ensureFlags();
const http = createServer(createApp());
const sockets = createSockets(http);
const stopWorkers = env.RUN_WORKER ? await startWorkers() : null;
http.listen(env.PORT, '0.0.0.0', () => logger.info(`VYBEX API on http://localhost:${env.PORT}  docs: /docs  AI: ${env.AI_PROVIDER}`));
let stopping = false;
async function stop() {
  if (stopping) return; stopping = true;
  setTimeout(() => process.exit(1), 10_000).unref();
  await sockets.close(); await stopWorkers?.(); await closeQueues(); await disconnectDb(); closeRedis(); process.exit(0);
}
process.on('SIGTERM', stop); process.on('SIGINT', stop);
