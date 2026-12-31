import { ref } from 'vue';

const WEB_GATEWAY_TOKEN_STORAGE_KEY = 'operon:gateway-token';
const HASH_TOKEN_PARAM = 'gatewayToken';

/**
 * Reactive flag raised when a non-Tauri web runtime receives HTTP 401 from
 * the local gateway so the UI can prompt the user to pair a Bearer token.
 */
export const gatewayAuthRequired = ref(false);

export function isLoopbackHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' || host === '127.0.0.1' || host === 'tauri.localhost'
  );
}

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

export function readWebStoredGatewayToken(): string | undefined {
  const storage = getSessionStorage();
  if (!storage) return undefined;
  try {
    const clean = storage.getItem(WEB_GATEWAY_TOKEN_STORAGE_KEY)?.trim();
    return clean || undefined;
  } catch {
    return undefined;
  }
}

export function writeWebStoredGatewayToken(token: string): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(WEB_GATEWAY_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota or privacy-mode restrictions.
  }
}

export function clearStoredWebGatewayToken(): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(WEB_GATEWAY_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function setWebGatewayToken(token: string): void {
  const clean = token.trim();
  if (!clean) {
    clearStoredWebGatewayToken();
    return;
  }
  writeWebStoredGatewayToken(clean);
  gatewayAuthRequired.value = false;
}

/**
 * Extracts `#gatewayToken=<token>` from the URL hash, persists it in
 * `sessionStorage`, and strips the secret from the address bar immediately.
 */
export function consumeHashGatewayToken(): string | undefined {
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
    // Ignore history API errors in restricted frames.
  }

  return clean;
}

export function resolveWebGatewayToken(): string | undefined {
  return consumeHashGatewayToken() ?? readWebStoredGatewayToken();
}
