import type { Request, Response } from 'express';
import { createNoventraApp } from '../server.ts';

let appPromise: ReturnType<typeof createNoventraApp> | null = null;

function getApp() {
  if (!appPromise) {
    appPromise = createNoventraApp({ skipVite: true }).catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getApp();
  app(req, res);
}
