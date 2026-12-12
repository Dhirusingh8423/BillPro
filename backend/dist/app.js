import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createBusinessRouter } from './routes/business.routes.js';
import { billingWebhookController } from './controllers/subscription.controller.js';
import { sanitizeNoSqlPayload } from './utils/sanitize.js';
export function createApp() {
    const env = getEnv();
    const app = express();
    app.set('trust proxy', 1);
    // Security headers
    app.use(helmet());
    // Strict CORS allowlist (strip trailing slashes so Render env values with `/` still match)
    const allowedOrigins = Array.from(new Set([
        ...env.CORS_ORIGIN.split(',')
            .map((o) => o.trim().replace(/\/+$/, ''))
            .filter(Boolean),
        'https://billprooo.vercel.app',
    ]));
    const corsOptions = {
        origin(origin, callback) {
            const normalized = origin?.replace(/\/+$/, '');
            if (!normalized || allowedOrigins.includes(normalized)) {
                callback(null, true);
                return;
            }
            callback(new Error('Origin not allowed by CORS'));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Business-Id'],
    };
    app.use(cors(corsOptions));
    app.options('*', cors(corsOptions));
    app.use(rateLimit({
        windowMs: 15 * 60 * 1000,
        max: env.NODE_ENV === 'test' ? 2000 : 300,
        standardHeaders: true,
        legacyHeaders: false,
    }));
    app.use(express.json({ limit: '1mb' }));
    app.use(cookieParser());
    // NoSQL injection payload sanitization
    app.use((req, _res, next) => {
        if (req.body)
            req.body = sanitizeNoSqlPayload(req.body);
        if (req.query)
            req.query = sanitizeNoSqlPayload(req.query);
        if (req.params)
            req.params = sanitizeNoSqlPayload(req.params);
        next();
    });
    app.use(requestLogger);
    app.get('/', (_req, res) => {
        const dbReady = mongoose.connection.readyState === 1;
        res.status(200).json({
            success: true,
            data: {
                service: 'billpro-api',
                status: dbReady ? 'healthy' : 'degraded',
                health: '/api/v1/health',
            },
        });
    });
    app.get('/api/v1/health', (_req, res) => {
        const dbReady = mongoose.connection.readyState === 1;
        res.status(dbReady ? 200 : 503).json({
            success: dbReady,
            data: {
                service: 'billpro-api',
                status: dbReady ? 'healthy' : 'degraded',
                timestamp: new Date().toISOString(),
            },
        });
    });
    app.use('/api/v1/auth', createAuthRouter());
    app.use('/api/v1/businesses', createBusinessRouter());
    app.use('/api/v1/admin', createAdminRouter());
    app.post('/api/v1/webhooks/billing', billingWebhookController);
    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
