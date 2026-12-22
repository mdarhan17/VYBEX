import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { logger } from '../config/logger.js';
export const notFoundHandler: RequestHandler = (_q, res) => { res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint' } }); };
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof AppError) { res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } }); return; }
  if (err instanceof multer.MulterError) {
    const big = err.code === 'LIMIT_FILE_SIZE';
    res.status(big ? 413 : 400).json({ error: { code: big ? 'file_too_large' : 'upload_error', message: big ? 'That file is too large' : 'Upload failed' } }); return;
  }
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) { res.status(status).json({ error: { code: 'bad_request', message: 'The request could not be read' } }); return; }
  logger.error({ err, path: req.path }, 'unhandled error');
  res.status(500).json({ error: { code: 'internal', message: 'Something broke on our side. Try again.' } });
};
