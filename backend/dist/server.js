import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { getEnv } from './config/env.js';
async function bootstrap() {
    const env = getEnv();
    await connectDatabase(env.MONGODB_URI);
    const app = createApp();
    const server = app.listen(env.PORT, () => {
        console.info(`BillPro API listening on port ${env.PORT} (${env.NODE_ENV})`);
    });
    const shutdown = async () => {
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
