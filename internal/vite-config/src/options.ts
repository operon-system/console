import type { Options as PwaPluginOptions } from 'vite-plugin-pwa';

const isDevelopment = process.env.NODE_ENV === 'development';

const getDefaultPwaOptions = (name: string): Partial<PwaPluginOptions> => ({
  manifest: {
    description: 'Admin is the unified administration portal for Platform.',
    icons: [
      {
        sizes: '192x192',
        src: '/pwa-192x192.png',
        type: 'image/png',
      },
      {
        sizes: '512x512',
        src: '/pwa-512x512.png',
        type: 'image/png',
      },
    ],
    name: `${name}${isDevelopment ? ' dev' : ''}`,
    short_name: `${name}${isDevelopment ? ' dev' : ''}`,
  },
});

export { getDefaultPwaOptions };
