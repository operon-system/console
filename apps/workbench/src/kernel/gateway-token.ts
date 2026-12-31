import {
  clearStoredWebGatewayToken as clearKernelWebGatewayToken,
  consumeHashGatewayToken,
  gatewayAuthRequired,
  isLoopbackHost,
  isTauriRuntime,
  readWebStoredGatewayToken,
  setGatewayAuthRequired,
  setWebGatewayToken as setKernelWebGatewayToken,
} from '@operon/kernel';

let cachedToken: null | string = null;
let inflightRead: null | Promise<string | undefined> = null;

export { gatewayAuthRequired, isTauriRuntime, setGatewayAuthRequired };

export function clearStoredWebGatewayToken(): void {
  cachedToken = null;
  clearKernelWebGatewayToken();
}

export function setWebGatewayToken(token: string): void {
  const clean = token.trim();
  if (!clean) {
    clearStoredWebGatewayToken();
    return;
  }
  setKernelWebGatewayToken(clean);
  cachedToken = clean;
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
