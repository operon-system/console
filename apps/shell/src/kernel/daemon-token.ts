import { ref } from 'vue';

const WEB_DAEMON_TOKEN_STORAGE_KEY = 'operon:daemon-token';
const HASH_TOKEN_PARAM = 'daemonToken';

let cachedToken: null | string = null;
let inflightRead: null | Promise<string | undefined> = null;

/**
 * Reactive flag raised when a non-Tauri web runtime receives HTTP 401 from
 * the local daemon so the host shell can prompt the user to pair a token.
 */
export const daemonAuthRequired = ref(false);

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function setDaemonAuthRequired(required: boolean): void {
  daemonAuthRequired.value = required && !isTauriRuntime();
}

function getSessionStorage(): null | Storage {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readWebStoredDaemonToken(): string | undefined {
  const storage = getSessionStorage();
  if (!storage) return undefined;
  try {
    const clean = storage.getItem(WEB_DAEMON_TOKEN_STORAGE_KEY)?.trim();
    return clean || undefined;
  } catch {
    return undefined;
  }
}

function writeWebStoredDaemonToken(token: string): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(WEB_DAEMON_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage quota / privacy mode restrictions
  }
}

export function clearStoredWebDaemonToken(): void {
  cachedToken = null;
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(WEB_DAEMON_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function setWebDaemonToken(token: string): void {
  const clean = token.trim();
  if (!clean) {
    clearStoredWebDaemonToken();
    return;
  }
  writeWebStoredDaemonToken(clean);
  cachedToken = clean;
  daemonAuthRequired.value = false;
}

/**
 * Extracts `#daemonToken=<token>` passed by `opn desk --web`, stores it in
 * `sessionStorage`, and strips the parameter from the address bar immediately.
 */
function consumeHashDaemonToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const hash = window.location.hash;
  if (!hash || !hash.includes(`${HASH_TOKEN_PARAM}=`)) return undefined;

  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(rawHash);
  const clean = params.get(HASH_TOKEN_PARAM)?.trim();
  if (!clean) return undefined;

  writeWebStoredDaemonToken(clean);

  try {
    params.delete(HASH_TOKEN_PARAM);
    const nextHash = params.toString();
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash ? `#${nextHash}` : ''}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    // ignore history API errors in restricted frames
  }

  return clean;
}

function isLoopbackHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' || host === '127.0.0.1' || host === 'tauri.localhost'
  );
}

export function getCachedDaemonToken(): string | undefined {
  return cachedToken ?? undefined;
}

export function clearDaemonToken(): void {
  cachedToken = null;
}

async function fetchBridgeToken(): Promise<string | undefined> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const token = await invoke<null | string>('get_daemon_token');
      const clean = token?.trim();
      if (clean) return clean;
    } catch {
      // fallback to web token sources if dev
    }
  }

  const hashToken = consumeHashDaemonToken();
  if (hashToken) return hashToken;

  const storedToken = readWebStoredDaemonToken();
  if (storedToken) return storedToken;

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
      // Ignore the unreachable bridge.
    }
  }

  return undefined;
}

export async function refreshDaemonToken(): Promise<string | undefined> {
  if (inflightRead) return inflightRead;
  cachedToken = null;
  inflightRead = (async () => {
    try {
      const resolved = await fetchBridgeToken();
      if (resolved) cachedToken = resolved;
      return resolved;
    } finally {
      inflightRead = null;
    }
  })();
  return inflightRead;
}

export async function getDaemonToken(): Promise<string | undefined> {
  if (cachedToken) return cachedToken;
  if (inflightRead) return inflightRead;
  return refreshDaemonToken();
}
