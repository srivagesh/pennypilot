import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      ...(err.errors ? { errors: err.errors } : {})
    });
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: err.message,
      code: 'UPLOAD_ERROR'
    });
  }

  const pgErr = err as { code?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'A record with those unique values already exists',
      code: 'DUPLICATE_KEY'
    });
  }

  if (pgErr?.code === '22P02') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier or value syntax',
      code: 'INVALID_ID'
    });
  }

  if (pgErr?.code === '23503' || pgErr?.code === '23514') {
    return res.status(400).json({
      success: false,
      message: 'Database constraint violation',
      code: 'CONSTRAINT_ERROR'
    });
  }

  if (env.NODE_ENV !== 'test') {
    console.error('Unhandled server error:', err);
  }

  return res.status(500).json({
    success: false,
    message:
      env.NODE_ENV === 'production'
        ? 'An unexpected internal error occurred'
        : err instanceof Error
          ? err.message
          : 'Internal server error',
    code: 'INTERNAL_ERROR'
  });
}
