import { defineConfig } from '@operon/vite-config';

export default defineConfig(async () => {
  return {
    application: {
      html: true,
      pwa: true,
      pwaOptions: {
        injectRegister: 'auto',
        manifest: {
          background_color: '#09090b',
          categories: ['education'],
          description:
            'Offline-first multiple-choice quizzes for Math, Vietnamese, Java, Rust, and custom CSV/JSON packs.',
          display: 'standalone',
          icons: [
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
          id: '/',
          lang: 'vi',
          name: 'Operon Quiz',
          orientation: 'portrait-primary',
          short_name: 'Quiz',
          start_url: '/',
          theme_color: '#18181b',
        },
        registerType: 'autoUpdate',
        workbox: {
          globIgnores: ['og-image.png'],
          globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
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
