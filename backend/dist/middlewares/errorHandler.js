import { getEnv } from '../config/env.js';
import { AppError } from '../utils/errors.js';
export function notFoundHandler(_req, res) {
    res.status(404).json({
        success: false,
        error: {
            code: 'NOT_FOUND',
            message: 'Endpoint not found',
        },
    });
}
export function errorHandler(err, _req, res, _next) {
    const env = getEnv();
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            success: false,
            error: {
                code: err.code,
                message: err.message,
                ...(err.details ? { details: err.details } : {}),
            },
        });
        return;
    }
    // Mongoose duplicate key error
    if (typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        err.code === 11000) {
        res.status(409).json({
            success: false,
            error: {
                code: 'CONFLICT',
                message: 'A record with this unique value already exists',
            },
        });
        return;
    }
    if (env.NODE_ENV !== 'test') {
        console.error('[BillPro API Error]', err);
    }
    res.status(500).json({
        success: false,
        error: {
            code: 'INTERNAL_ERROR',
            message: env.NODE_ENV === 'production' ? 'An unexpected error occurred' : String(err),
        },
    });
}
