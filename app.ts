import express, { type NextFunction, type Request, type Response } from 'express';
import { createNoventraApp } from './server.ts';

const app = express();

let noventraAppPromise: Promise<express.Express> | null = null;

function getNoventraApp(): Promise<express.Express> {
  if (!noventraAppPromise) {
    noventraAppPromise = createNoventraApp({ skipVite: true }).catch((err) => {
      noventraAppPromise = null;
      throw err;
    });
  }
  return noventraAppPromise;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  getNoventraApp()
    .then((noventraApp) => noventraApp(req, res, next))
    .catch(next);
});

app.get('/', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'noventra-api' });
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  console.error('[Noventra Vercel Error]', err);
  if (res.headersSent) return;
  if (req.path.startsWith('/api/')) {
    res.status(500).json({ error: 'Internal server error.' });
  } else {
    res.status(500).send('Internal server error.');
  }
});

export default app;
