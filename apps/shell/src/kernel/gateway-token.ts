import { ref } from 'vue';

const WEB_GATEWAY_TOKEN_STORAGE_KEY = 'operon:gateway-token';
const HASH_TOKEN_PARAM = 'gatewayToken';

let cachedToken: null | string = null;
let inflightRead: null | Promise<string | undefined> = null;

/**
 * Reactive flag raised when a non-Tauri web runtime receives HTTP 401 from
 * the local gateway so the host shell can prompt the user to pair a token.
 */
export const gatewayAuthRequired = ref(false);

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function setGatewayAuthRequired(required: boolean): void {
  gatewayAuthRequired.value = required && !isTauriRuntime();
}

function getSessionStorage(): null | Storage {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readWebStoredGatewayToken(): string | undefined {
  const storage = getSessionStorage();
  if (!storage) return undefined;
  try {
    const clean = storage.getItem(WEB_GATEWAY_TOKEN_STORAGE_KEY)?.trim();
    return clean || undefined;
  } catch {
    return undefined;
  }
}

function writeWebStoredGatewayToken(token: string): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(WEB_GATEWAY_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage quota / privacy mode restrictions
  }
}

export function clearStoredWebGatewayToken(): void {
  cachedToken = null;
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(WEB_GATEWAY_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function setWebGatewayToken(token: string): void {
  const clean = token.trim();
  if (!clean) {
    clearStoredWebGatewayToken();
    return;
  }
  writeWebStoredGatewayToken(clean);
  cachedToken = clean;
  gatewayAuthRequired.value = false;
}

/**
 * Extracts `#gatewayToken=<token>` passed by `opn desk --web`, stores it in
 * `sessionStorage`, and strips the parameter from the address bar immediately.
 */
function consumeHashGatewayToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const hash = window.location.hash;
  if (!hash || !hash.includes(`${HASH_TOKEN_PARAM}=`)) return undefined;

  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(rawHash);
  const clean = params.get(HASH_TOKEN_PARAM)?.trim();
  if (!clean) return undefined;

  writeWebStoredGatewayToken(clean);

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

export function getCachedGatewayToken(): string | undefined {
  return cachedToken ?? undefined;
}

export function clearGatewayToken(): void {
  cachedToken = null;
}

async function fetchBridgeToken(): Promise<string | undefined> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const token = await invoke<null | string>('get_gateway_token');
      const clean = token?.trim();
      if (clean) return clean;
    } catch {
      // fallback to web token sources if dev
    }
  }

  const hashToken = consumeHashGatewayToken();
  if (hashToken) return hashToken;

  const storedToken = readWebStoredGatewayToken();
  if (storedToken) return storedToken;

  const isTestEnv = import.meta.env?.MODE === 'test';
  if (
    !isTestEnv &&
    import.meta.env?.DEV &&
    isLoopbackHost() &&
    typeof fetch !== 'undefined'
  ) {
    try {
      const res = await fetch('/__operon/gateway-token', {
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

export async function refreshGatewayToken(): Promise<string | undefined> {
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

export async function getGatewayToken(): Promise<string | undefined> {
  if (cachedToken) return cachedToken;
  if (inflightRead) return inflightRead;
  return refreshGatewayToken();
}
