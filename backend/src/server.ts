import cors from 'cors';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { store } from './db/store.js';
import { authMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/api.js';
import { initJobQueue } from './services/jobQueue.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function createApp() {
  const app = express();
  const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.RENDER_EXTERNAL_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ].filter((origin): origin is string => Boolean(origin));

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '3mb' }));
  app.use('/api', authMiddleware, apiRouter);

  // Serve built frontend SPA in production / single-service deployments (e.g., Render)
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  const indexHtml = path.join(frontendDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(frontendDist));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  app.use(errorHandler);
  return app;
}

async function start() {
  await store.init();
  await initJobQueue();

  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[CloudEagle API] Listening on http://0.0.0.0:${port} (Postgres: ${store.pgConnected ? 'connected' : 'demo-store'})`
    );
  });
}

if (process.env.NODE_ENV !== 'test') {
  start().catch((err) => {
    console.error('[CloudEagle API] Fatal startup error:', err);
    process.exit(1);
  });
}
