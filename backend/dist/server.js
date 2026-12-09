import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { getEnv } from './config/env.js';
async function bootstrap() {
    const env = getEnv();
    const app = createApp();
    const server = app.listen(env.PORT, '0.0.0.0', () => {
        console.info(`BillPro API listening on port ${env.PORT} (${env.NODE_ENV})`);
    });
    let retryTimer = null;
    let shuttingDown = false;
    const connectWithRetry = async () => {
        if (shuttingDown)
            return;
        try {
            await connectDatabase(env.MONGODB_URI);
            console.info('Connected to MongoDB');
        }
        catch (err) {
            console.error('MongoDB connection failed, retrying in 5s:', err instanceof Error ? err.message : err);
            if (!shuttingDown) {
                retryTimer = setTimeout(connectWithRetry, 5000);
            }
        }
    };
    void connectWithRetry();
    const shutdown = async () => {
        shuttingDown = true;
        if (retryTimer)
            clearTimeout(retryTimer);
        server.close(async () => {
            await disconnectDatabase();
            process.exit(0);
        });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
bootstrap().catch((err) => {
    console.error('Failed to start BillPro API:', err);
    process.exit(1);
});
