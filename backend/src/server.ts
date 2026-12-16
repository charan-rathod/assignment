import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { store } from './db/store.js';
import { authMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/api.js';
import { initJobQueue } from './services/jobQueue.js';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export function createApp() {
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: process.env.FRONTEND_URL || ['http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '3mb' }));
  app.use('/api', authMiddleware, apiRouter);
  app.use(errorHandler);
  return app;
}

async function start() {
  await store.init();
  await initJobQueue();

  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(
      `[CloudEagle API] Listening on http://localhost:${port} (Postgres: ${store.pgConnected ? 'connected' : 'demo-store'})`
    );
  });
}

if (process.env.NODE_ENV !== 'test') {
  start().catch((err) => {
    console.error('[CloudEagle API] Fatal startup error:', err);
    process.exit(1);
  });
}
