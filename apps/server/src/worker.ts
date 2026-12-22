import { connectDb, disconnectDb } from './config/db.js';
import { closeRedis } from './config/redis.js';
import { closeQueues } from './jobs/queues.js';
import { startWorkers } from './jobs/worker.js';
import { createSockets } from './sockets/index.js';
/** Runs background jobs in their own process. Set RUN_WORKER=false on the API when you use this. */
await connectDb();
const sockets = createSockets();
const stopWorkers = await startWorkers();
const stop = async () => { await stopWorkers(); await sockets.close(); await closeQueues(); await disconnectDb(); closeRedis(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
