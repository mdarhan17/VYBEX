export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}
export const badRequest = (m: string, code = 'bad_request') => new AppError(400, code, m);
export const unauthorized = (m = 'Log in to continue', code = 'unauthorized') => new AppError(401, code, m);
export const forbidden = (m = 'You do not have access to this', code = 'forbidden') => new AppError(403, code, m);
export const notFound = (m = 'This is not available', code = 'not_found') => new AppError(404, code, m);
export const conflict = (m: string, code = 'conflict') => new AppError(409, code, m);
export const unavailable = (m: string, code = 'unavailable') => new AppError(503, code, m);
