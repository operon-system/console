import type { CSSOptions, Plugin, UserConfig } from 'vite';

import type { DefineApplicationOptions } from '../typing';

import fs from 'node:fs';
import os from 'node:os';
import path, { relative } from 'node:path';

import { findMonorepoRoot } from '@operon/node-utils';

import { NodePackageImporter } from 'sass-embedded';
import { defineConfig, loadEnv, mergeConfig } from 'vite';

import { getDefaultPwaOptions } from '../options';
import { loadApplicationPlugins } from '../plugins';
import { loadAndConvertEnv } from '../utils/env';
import { getCommonConfig } from './common';

function defineApplicationConfig(userConfigPromise?: DefineApplicationOptions) {
  return defineConfig(async (config) => {
    const options = await userConfigPromise?.(config);
    const { appTitle, base, port, ...envConfig } = await loadAndConvertEnv();
    const { command, mode } = config;
    const { application = {}, vite = {} } = options || {};
    const root = process.cwd();
    const isBuild = command === 'build';
    const env = loadEnv(mode, root);

    const plugins = await loadApplicationPlugins({
      devtools: true,
      env,
      extraAppConfig: true,
      html: true,
      i18n: true,
      injectAppLoading: true,
      injectMetadata: true,
      isBuild,
      license: true,
      mode,
      print: !isBuild,
      printInfoMap: {
        'Admin Docs': 'https://github.com/operon-system/operon#readme',
      },
      pwa: true,
      pwaOptions: getDefaultPwaOptions(appTitle),
      ...envConfig,
      ...application,
    });

    if (!isBuild) {
      plugins.push(createGatewayTokenBridgePlugin());
    }

    const { injectGlobalScss = true } = application;

    const applicationConfig: UserConfig = {
      base,
      build: {
        rolldownOptions: {
          output: {
            assetFileNames: '[ext]/[name]-[hash].[ext]',
            chunkFileNames: 'js/[name]-[hash].js',
            entryFileNames: 'jse/index-[name]-[hash].js',
            minify: isBuild
              ? {
                  compress: {
                    dropDebugger: true,
                  },
                }
              : false,
          },
        },
        target: 'es2022',
      },
      css: createCssOptions(injectGlobalScss),
      plugins,
      server: {
        port,
        warmup: {
          // Warmup files
          clientFiles: [
            './index.html',
            './src/bootstrap.ts',
            './src/{views,layouts,router,store,api,adapter}/*',
          ],
        },
      },
    };

    const mergedCommonConfig = mergeConfig(
      await getCommonConfig(),
      applicationConfig,
    );
    return mergeConfig(mergedCommonConfig, vite);
  });
}

function createCssOptions(injectGlobalScss = true): CSSOptions {
  const root = findMonorepoRoot();
  return {
    preprocessorOptions: injectGlobalScss
      ? {
          scss: {
            additionalData: (content: string, filepath: string) => {
              const relativePath = relative(root, filepath);
              // Inject global styles into apps
              if (relativePath.startsWith(`apps${path.sep}`)) {
                return `@use "@operon/styles/global" as *;\n${content}`;
              }
              return content;
            },
            // api: 'modern',
            importers: [new NodePackageImporter()],
          },
        }
      : {},
  };
}

function readDevGatewayToken(): null | string {
  const explicit = process.env.OPERON_GATEWAY_TOKEN?.trim();
  if (explicit) return explicit;

  const dataDir =
    process.env.DATA_DIR?.trim() || process.env.OPERON_HOME?.trim();
  const baseDir = dataDir || path.join(os.homedir(), '.operon');
  const tokenPath = path.join(baseDir, 'gateway', 'gateway.token');
  try {
    const raw = fs.readFileSync(tokenPath, 'utf8').trim();
    return raw || null;
  } catch {
    return null;
  }
}

function createGatewayTokenBridgePlugin(): Plugin {
  return {
    configureServer(server) {
      server.middlewares.use('/__operon/gateway-token', (req, res) => {
        const addr = req.socket?.remoteAddress || '';
        const isLoopback =
          addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (!isLoopback) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        const fetchSite = String(req.headers['sec-fetch-site'] || '');
        if (fetchSite === 'cross-site' || fetchSite === 'same-site') {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        const origin = req.headers.origin;
        if (typeof origin === 'string' && origin.length > 0) {
          let originHost: string;
          try {
            originHost = new URL(origin).host;
          } catch {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
          if (!req.headers.host || originHost !== req.headers.host) {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
        }
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ token: readDevGatewayToken() }));
      });
    },
    name: 'operon-gateway-token-bridge',
  };
}

export { defineApplicationConfig };
