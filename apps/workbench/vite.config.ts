import process from 'node:process';

import { defineConfig } from '@operon/vite-config';

import { loadEnv } from 'vite';

const isTauri = Boolean(process.env.TAURI_ENV_PLATFORM);

export default defineConfig(async ({ mode }) => {
  const appTitle =
    loadEnv(mode, process.cwd(), 'VITE_').VITE_APP_TITLE ?? 'Operon Console';

  return {
    application: {
      pwa: !isTauri,
      sharedLogos: true,
      pwaOptions: isTauri
        ? undefined
        : {
            registerType: 'autoUpdate',
            workbox: {
              clientsClaim: true,
              skipWaiting: true,
            },
            manifest: {
              background_color: '#09090b',
              description: 'Operon Local Management & Operations Console',
              display: 'standalone',
              display_override: ['standalone', 'minimal-ui'],
              icons: [
                {
                  purpose: 'any',
                  sizes: 'any',
                  src: '/favicon.svg',
                  type: 'image/svg+xml',
                },
                {
                  purpose: 'any',
                  sizes: '192x192',
                  src: '/pwa-192x192.png',
                  type: 'image/png',
                },
                {
                  purpose: 'any',
                  sizes: '512x512',
                  src: '/pwa-512x512.png',
                  type: 'image/png',
                },
                {
                  purpose: 'maskable',
                  sizes: '192x192',
                  src: '/pwa-maskable-192x192.png',
                  type: 'image/png',
                },
                {
                  purpose: 'maskable',
                  sizes: '512x512',
                  src: '/pwa-maskable-512x512.png',
                  type: 'image/png',
                },
              ],
              id: '/app/console',
              lang: 'en',
              name: 'Operon',
              scope: '/',
              short_name: 'Operon',
              start_url: '/',
              theme_color: '#09090b',
            },
          },
    },
    vite: {
      clearScreen: false,
      plugins: [
        {
          name: 'shell-app-title',
          transformIndexHtml: {
            order: 'pre',
            handler(html) {
              return html.replaceAll('%VITE_APP_TITLE%', appTitle);
            },
          },
        },
      ],
      resolve: {
        dedupe: ['vue', 'vue-router', 'pinia'],
      },
      server: {
        strictPort: true,
        port: 5320,
      },
      envPrefix: ['VITE_', 'TAURI_ENV_*'],
    },
  };
});
