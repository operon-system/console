const STORAGE_KEY = 'operon:daemon-token';

let cachedToken: null | string = null;
let inflightRead: null | Promise<string | undefined> = null;

function isLoopbackHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' || host === '127.0.0.1' || host === 'tauri.localhost'
  );
}

function readStoredToken(): string | undefined {
  if (typeof localStorage === 'undefined') return undefined;
  try {
    const val = localStorage.getItem(STORAGE_KEY)?.trim();
    return val || undefined;
  } catch {
    return undefined;
  }
}

export function getCachedDaemonToken(): string | undefined {
  return cachedToken ?? readStoredToken();
}

export function setDaemonToken(token: string): void {
  const clean = token.trim();
  if (!clean) return;
  cachedToken = clean;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      // ignore storage errors
    }
  }
}

export function clearDaemonToken(): void {
  cachedToken = null;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

async function fetchBridgeToken(): Promise<string | undefined> {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const token = await invoke<null | string>('get_daemon_token');
      const clean = token?.trim();
      if (clean) return clean;
    } catch {
      // fallback to Vite bridge if dev
    }
  }

  const isTestEnv = import.meta.env?.MODE === 'test';
  if (
    !isTestEnv &&
    import.meta.env?.DEV &&
    isLoopbackHost() &&
    typeof fetch !== 'undefined'
  ) {
    try {
      const res = await fetch('/__operon/daemon-token', {
        cache: 'no-store',
        method: 'GET',
      });
      if (res.ok) {
        const data = (await res.json()) as { token?: null | string };
        const clean = data?.token?.trim();
        if (clean) return clean;
      }
    } catch {
      // ignore offline bridge
    }
  }

  return undefined;
}

export async function refreshDaemonToken(): Promise<string | undefined> {
  cachedToken = null;
  inflightRead = (async () => {
    const resolved = (await fetchBridgeToken()) ?? readStoredToken();
    if (resolved) cachedToken = resolved;
    inflightRead = null;
    return resolved;
  })();
  return inflightRead;
}

export async function getDaemonToken(): Promise<string | undefined> {
  const existing = getCachedDaemonToken();
  if (existing) return existing;
  if (inflightRead) return inflightRead;
  return refreshDaemonToken();
}
