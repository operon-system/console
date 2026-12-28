import { defineConfig } from '@operon/vite-config';

export default defineConfig(async () => {
  return {
    application: {
      html: true,
      pwa: true,
      sharedLogos: true,
      pwaOptions: {
        injectRegister: 'auto',
        manifest: {
          background_color: '#09090b',
          categories: ['education'],
          description:
            'Kho đề trắc nghiệm offline: Toán, Tiếng Việt, Java và bộ đề CSV/JSON tự nhập.',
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
          id: '/app/quiz',
          lang: 'vi',
          name: 'Quiz',
          orientation: 'portrait-primary',
          scope: '/',
          screenshots: [
            {
              form_factor: 'narrow',
              label: 'Kho đề Quiz trên di động',
              sizes: '540x960',
              src: '/screenshots/mobile.png',
              type: 'image/png',
            },
            {
              form_factor: 'wide',
              label: 'Kho đề Quiz trên máy tính',
              sizes: '1280x720',
              src: '/screenshots/desktop.png',
              type: 'image/png',
            },
          ],
          short_name: 'Quiz',
          start_url: '/',
          theme_color: '#09090b',
        },
        registerType: 'autoUpdate',
        workbox: {
          globIgnores: ['og-image.png', 'screenshots/**'],
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
      },
    },
    vite: {
      server: {
        cors: true,
        host: true,
        port: 5331,
      },
    },
  };
});
