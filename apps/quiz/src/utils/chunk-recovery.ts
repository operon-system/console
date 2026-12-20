import type { Router } from 'vue-router';

const RELOAD_GUARD_KEY = 'opn:quiz_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 10_000;

const STALE_CHUNK_PATTERNS = [
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'loading chunk',
  'unable to preload css',
];

export function isStaleChunkError(error: unknown): boolean {
  const message = (
    error instanceof Error ? error.message : String(error ?? '')
  ).toLowerCase();
  return STALE_CHUNK_PATTERNS.some((pattern) => message.includes(pattern));
}

export function reloadOnStaleChunk(
  targetPath?: string,
  navigate?: (url: string) => void,
  reload?: () => void,
): boolean {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  try {
    const last = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (last && now - Number(last) < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    // Ignore storage errors in restricted contexts and still reload once.
  }

  if (targetPath && targetPath.startsWith('/')) {
    if (navigate) navigate(targetPath);
    else window.location.assign(targetPath);
  } else if (reload) {
    reload();
  } else {
    window.location.reload();
  }
  return true;
}

export function installChunkRecovery(router: Router): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    reloadOnStaleChunk();
  });
  router.onError((error, to) => {
    if (isStaleChunkError(error)) {
      reloadOnStaleChunk(to?.fullPath);
    }
  });
}
