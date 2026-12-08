import type { Express, Request, Response } from 'express';

let appPromise: Promise<Express> | undefined;

function restoreForwardedPath(req: Request): void {
  const parsed = new URL(req.url ?? '/', 'http://vercel.local');
  const forwardedPath = parsed.searchParams.get('__vercel_path');
  if (!forwardedPath || !/^\/(?:api(?:\/|$)|admin(?:\/|$))/.test(forwardedPath)) return;
  parsed.searchParams.delete('__vercel_path');
  req.url = `${forwardedPath}${parsed.search}`;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  if (process.env.APP_MODE !== 'storefront') {
    res.status(404).end();
    return;
  }

  restoreForwardedPath(req);
  appPromise ??= import('../server.ts').then(({ createApp }) => createApp());
  const app = await appPromise;
  app(req, res);
}
