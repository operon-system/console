import type { Component } from 'vue';

export interface MicroAppManifest<TRoute = any> {
  /** Unique micro-app identifier (e.g. 'browsers', 'system', 'workspaces') */
  id: string;
  /** Human-readable display name */
  name?: string;
  /** Version string */
  version?: string;
  /** Default redirect subpath relative to app root */
  defaultPath: string;
  /** Lazy-loads the micro-app's scoped locale dictionary when its route activates */
  setupLocales?: () => Promise<void>;
  /** Generates route records given an i18n translation function */
  routes: (t: (key: string) => string) => TRoute[];
}

export interface RemoteRouteOptions<TRoute = any> {
  /** Micro-app identifier */
  appId: string;
  /** Fallback manifest bundled with the application */
  manifest: MicroAppManifest<TRoute>;
  /** i18n translation function */
  t: (key: string) => string;
}

/**
 * Creates Vue Router lazy route records (`() => Promise<Component>`) without
 * wrapping in `defineAsyncComponent()` (avoids `[VUE_ROUTER_R0029]`), loading
 * `manifest.setupLocales()` in parallel when a route activates.
 */
export function createRemoteRoute<
  TRoute extends Record<string, any> = Record<string, any>,
>(options: RemoteRouteOptions<TRoute>): TRoute[] {
  const { manifest, t } = options;

  return manifest.routes(t).map((route) => {
    if (typeof route.component !== 'function') {
      return route;
    }

    const originalLoader = route.component as () => Promise<Component>;
    const lazyLoader = async (): Promise<Component> => {
      const [bundledComponent] = await Promise.all([
        originalLoader(),
        manifest.setupLocales?.(),
      ]);
      return bundledComponent;
    };

    return {
      ...route,
      component: lazyLoader,
    };
  });
}
