import { pino } from 'pino';
import { env, isProd, isTest } from './env.js';
export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.refreshToken', '*.idToken'],
  ...(isProd || isTest ? {} : { transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname', translateTime: 'HH:MM:ss' } } }),
});
