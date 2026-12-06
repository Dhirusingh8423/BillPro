import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const env = getEnv();
  if (env.NODE_ENV === 'test') {
    next();
    return;
  }

  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    console.info(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs,
        userId: req.auth?.userId ?? null,
        businessId: req.tenant?.businessId ?? null,
      }),
    );
  });
  next();
}
