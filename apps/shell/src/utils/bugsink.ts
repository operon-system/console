import type { App, ComponentPublicInstance } from 'vue';
import type { Router } from 'vue-router';

export interface BugsinkConfig {
  dsn?: string;
  enabled?: boolean;
  environment?: string;
  release?: string;
}

export type SeverityLevel = 'debug' | 'error' | 'fatal' | 'info' | 'warning';

export interface LocalBreadcrumb {
  category?: string;
  data?: Record<string, any>;
  level?: SeverityLevel;
  message?: string;
  type?: string;
}

export const DEFAULT_BUGSINK_DSN = '';

const MAX_BREADCRUMBS = 50;
const capturedErrors = new WeakSet<object>();
const localBreadcrumbs: LocalBreadcrumb[] = [];

let isInitialized = false;
let earlyInterceptionSetup = false;

/**
 * External telemetry is always disabled in local-first Operon builds.
 */
export function isTelemetryDisabled(_customConfig?: BugsinkConfig): boolean {
  return true;
}

/**
 * Check if local error handler setup has completed.
 */
export function isBugsinkReady(): boolean {
  return isInitialized;
}

/**
 * Guarantee Vue-level errors (render / setup / watcher / i18n throws) are never
 * swallowed silently.
 */
export function installVueErrorHandler(app: App) {
  const previous = app.config.errorHandler;

  app.config.errorHandler = (
    err: unknown,
    instance: ComponentPublicInstance | null,
    info: string,
  ) => {
    const component =
      (instance?.$options as undefined | { name?: string })?.name ?? 'unknown';

    if (previous) {
      previous(err, instance, info);
    } else {
      captureError(err, { component, vue_info: String(info) });
    }

    console.error(`[vue-error] ${info} (component: ${component})`, err);
  };
}

/**
 * Sanitize URLs to redact sensitive query parameters (tokens, keys, secrets)
 */
export function sanitizeUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const isAbsolute =
      rawUrl.startsWith('http://') || rawUrl.startsWith('https://');
    const url = new URL(
      rawUrl,
      typeof window === 'undefined'
        ? 'http://localhost'
        : window.location.origin,
    );
    const sensitiveKeys = [
      'token',
      'access_token',
      'refresh_token',
      'apikey',
      'key',
      'secret',
      'password',
      'code',
      'cccd',
    ];
    for (const key of [...url.searchParams.keys()]) {
      if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) {
        url.searchParams.set(key, '[REDACTED]');
      }
    }
    return isAbsolute ? url.toString() : url.pathname + url.search;
  } catch {
    return rawUrl;
  }
}

/**
 * Early local error interception setup before Vue boots.
 */
export function initEarlyErrorInterception() {
  if (typeof window === 'undefined' || earlyInterceptionSetup) {
    return;
  }
  earlyInterceptionSetup = true;

  window.addEventListener('unhandledrejection', (event) => {
    try {
      const reason =
        event.reason ||
        new Error(`Unhandled rejection: ${String(event.reason)}`);
      captureError(reason, { phase: 'unhandled_promise_rejection' });
    } catch {
      // Fail-safe
    }
  });

  window.addEventListener(
    'error',
    (event) => {
      try {
        if (event.error) {
          captureError(event.error, {
            colno: event.colno,
            filename: event.filename,
            lineno: event.lineno,
            phase: 'window_global_error',
          });
        } else if (event.target && event.target !== window) {
          const target = event.target as HTMLElement;
          const tagName = target.tagName?.toLowerCase();
          const sourceUrl = (target as any).src || (target as any).href;
          if (sourceUrl) {
            addBreadcrumb({
              category: 'resource',
              level: 'warning',
              message: `Resource 404/load error: <${tagName}> ${sanitizeUrl(sourceUrl)}`,
            });
          }
        }
      } catch {
        // Fail-safe
      }
    },
    true,
  );
}

/**
 * Initialize local-only Vue 3 error logging (no external network transmission).
 */
export function initBugsink(
  app: App,
  router?: Router,
  _customConfig?: BugsinkConfig,
) {
  installVueErrorHandler(app);
  isInitialized = true;

  if (router) {
    router.onError((error, to, from) => {
      captureError(error, {
        from: from?.fullPath,
        phase: 'router_navigation',
        to: to?.fullPath,
      });
    });
  }
}

/**
 * Record an error locally (deduplicated per Error instance).
 */
export function captureError(error: unknown, context?: Record<string, any>) {
  try {
    if (error && typeof error === 'object') {
      if (capturedErrors.has(error)) {
        return;
      }
      capturedErrors.add(error);
    }
    if (context) {
      addBreadcrumb({
        category: 'error',
        data: context,
        level: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  } catch {
    // Fail-safe
  }
}

/**
 * Record an informational or warning message in local breadcrumbs.
 */
export function captureMessage(
  message: string,
  level: SeverityLevel = 'info',
  context?: Record<string, any>,
) {
  try {
    addBreadcrumb({
      category: 'message',
      data: context,
      level,
      message,
    });
  } catch {
    // Fail-safe
  }
}

/**
 * Record a breadcrumb in the bounded local ring buffer.
 */
export function addBreadcrumb(breadcrumb: LocalBreadcrumb) {
  try {
    if (localBreadcrumbs.length >= MAX_BREADCRUMBS) {
      localBreadcrumbs.shift();
    }
    localBreadcrumbs.push(breadcrumb);
  } catch {
    // Fail-safe
  }
}

/**
 * Read bounded local breadcrumbs (useful for tests/diagnostics).
 */
export function getLocalBreadcrumbs(): readonly LocalBreadcrumb[] {
  return localBreadcrumbs;
}

/**
 * Record an HTTP network breadcrumb with sanitized URL.
 */
export function addNetworkBreadcrumb(data: {
  durationMs?: number;
  method: string;
  status?: number;
  url: string;
}) {
  try {
    addBreadcrumb({
      category: 'http',
      data: {
        duration_ms: data.durationMs,
        method: data.method.toUpperCase(),
        status_code: data.status,
        url: sanitizeUrl(data.url),
      },
      level: data.status && data.status >= 400 ? 'warning' : 'info',
      type: 'http',
    });
  } catch {
    // Fail-safe
  }
}

export function setBugsinkUser(
  _user: null | {
    email?: string;
    realName?: string;
    roles?: string[];
    userId?: string;
    username?: string;
  },
) {}

export function setBugsinkTag(
  _key: string,
  _value: null | string | undefined,
) {}
