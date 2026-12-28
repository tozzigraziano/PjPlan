import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';

// File con nome hashato prodotti da Vite: sicuri da tenere in cache a lungo
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

export function defaultFrontendDist(): string {
  // Da backend/src e da backend/dist: ../../frontend/dist
  return path.resolve(__dirname, '../../frontend/dist');
}

/**
 * Serve il build del frontend con fallback SPA su index.html per le GET fuori da /api.
 * Va montata dopo le rotte /api/v1 e prima del 404 finale.
 */
export function mountFrontend(app: Express, dir: string): void {
  const root = path.resolve(dir);
  const indexFile = path.join(root, 'index.html');
  if (!existsSync(indexFile)) {
    throw new Error(`SERVE_FRONTEND=true but ${indexFile} was not found (set FRONTEND_DIST or build the frontend)`);
  }

  app.use(
    express.static(root, {
      index: false,
      setHeaders(res, filePath) {
        const relative = path.relative(root, filePath).split(path.sep);
        res.setHeader('Cache-Control', relative[0] === 'assets' ? IMMUTABLE_CACHE : 'no-cache');
      },
    }),
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    // Un file mancante (asset, favicon, ...) deve restare 404, non diventare index.html
    const lastSegment = req.path.split('/').pop() ?? '';
    if (req.path.startsWith('/assets/') || lastSegment.includes('.')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root });
  });
}
