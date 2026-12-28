import type { PluginOption } from 'vite';

import fs from 'node:fs';
import path from 'node:path';

import { findMonorepoRoot } from '@operon/node-utils';

const LOGO_URL_RE = /^\/logos\/([a-z0-9-]+\.svg)(?:\?.*)?$/;

function resolveLogosDir(): string {
  return path.join(findMonorepoRoot(process.cwd()), 'packages/icons/src/logos');
}

function viteSharedLogosPlugin(): PluginOption {
  const logosDir = resolveLogosDir();
  return {
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        const match = LOGO_URL_RE.exec(req.url ?? '');
        const filename = match?.[1];
        if (!filename) {
          next();
          return;
        }
        const filePath = path.join(logosDir, filename);
        if (!fs.existsSync(filePath)) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        res.end(fs.readFileSync(filePath));
      });
    },
    generateBundle() {
      if (!fs.existsSync(logosDir)) return;
      for (const entry of fs
        .readdirSync(logosDir)
        .toSorted((a, b) => a.localeCompare(b))) {
        if (!/^[a-z0-9-]+\.svg$/.test(entry)) continue;
        this.emitFile({
          fileName: `logos/${entry}`,
          source: fs.readFileSync(path.join(logosDir, entry)),
          type: 'asset',
        });
      }
    },
    name: 'vite:shared-logos',
  };
}

export { viteSharedLogosPlugin };
