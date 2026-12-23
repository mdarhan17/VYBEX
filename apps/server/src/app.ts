import { join } from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import swagger from 'swagger-ui-express';
import { env, isProd, list } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { api } from './routes/index.js';
import { servePrivate } from './services/privateMedia.js';
import { storageRoot } from './services/storage.js';
import { openapi } from './utils/openapi.js';
export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // Development accepts any origin, because the address changes with each phone and emulator. Production uses the list.
  app.use(cors({ origin: isProd ? list(env.CORS_ORIGINS) : true, maxAge: 600 }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (r) => Boolean(r.url?.startsWith('/media') || r.url?.startsWith('/api/chat-media') || r.url === '/health') }, serializers: { req: (r) => ({ method: r.method, url: r.url?.split('?')[0] }), res: (r) => ({ status: r.statusCode }) } }));
  app.get('/health', (_q, res) => { const ok = mongoose.connection.readyState === 1; res.status(ok ? 200 : 503).json({ ok }); });
  // Only the public folder is served. Chat photos live next to it, under p/.
  if (env.STORAGE_DRIVER === 'local') app.use('/media/u', express.static(join(storageRoot, 'u'), { index: false, dotfiles: 'deny', immutable: true, maxAge: '365d', setHeaders: (r) => { r.setHeader('Content-Security-Policy', "default-src 'none'"); } }), notFoundHandler);
  if (!isProd) { const doc = openapi(); app.get('/openapi.json', (_q, res) => { res.json(doc); }); app.use('/docs', swagger.serve, swagger.setup(doc)); }
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/chat-media/:id/:size', servePrivate);
  app.use('/api', api);
  app.use(notFoundHandler, errorHandler);
  return app;
}
