import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { getDatabase } from './server/db';
import { createAuthRouter } from './server/authRoutes';

async function bootstrap() {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number.parseInt(process.env.PORT ?? '3000', 10);

  // Trust reverse proxy headers (Cloud Run / Cloudflare) for HTTPS cookie flags and client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  const db = getDatabase();
  app.use('/api', createAuthRouter(db));

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) {
      next();
      return;
    }
    const maybeErr = err as { type?: string; status?: number };
    if (maybeErr.type === 'entity.too.large' || maybeErr.status === 413) {
      res.status(413).json({ ok: false, message: 'حجم درخواست بیش از حد مجاز است.' });
      return;
    }
    if (err instanceof SyntaxError && maybeErr.status === 400) {
      res.status(400).json({ ok: false, message: 'قالب JSON درخواست نامعتبر است.' });
      return;
    }
    console.error('[faalino-server] API middleware error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false, message: 'خطایی در پردازش درخواست رخ داد.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Faalino server listening on http://localhost:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Faalino server:', err);
  process.exit(1);
});
