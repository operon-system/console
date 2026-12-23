import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { defineConfig } from '@operon/vite-config';

export default defineConfig(async () => {
  return {
    application: {
      extraAppConfig: false,
      html: false,
      injectAppLoading: false,
      pwa: false,
    },
    vite: {
      server: {
        cors: true,
        host: true,
        port: 5329,
      },
      ssgOptions: {
        dirStyle: 'nested',
        formatting: 'minify',
        includedRoutes() {
          return ['/', '/browser', '/quiz', '/404'];
        },
        async onFinished() {
          const distDir = path.resolve(process.cwd(), 'dist');
          const nestedNotFound = path.join(distDir, '404', 'index.html');
          const rootNotFound = path.join(distDir, '404.html');
          try {
            await fs.copyFile(nestedNotFound, rootNotFound);
            await fs.rm(path.join(distDir, '404'), {
              force: true,
              recursive: true,
            });
          } catch {
            // Skip when 404 route was not emitted (e.g., partial builds).
          }
        },
        script: 'async',
      },
    } as Record<string, unknown>,
  };
});
