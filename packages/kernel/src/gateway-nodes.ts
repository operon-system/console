import {
  clearStoredWebGatewayToken,
  readWebStoredGatewayToken,
  setGatewayAuthRequired,
  writeWebStoredGatewayToken,
} from './web-gateway-token';

export const DEFAULT_GATEWAY_PORT = 8765;
export const DEFAULT_LOCAL_NODE_ID = 'local-default';
export const DEFAULT_LOCAL_BASE_URL = `http://127.0.0.1:${DEFAULT_GATEWAY_PORT}`;

const GATEWAY_NODES_STORAGE_KEY = 'operon:gateway-nodes-v1';
const ACTIVE_GATEWAY_NODE_KEY = 'operon:gateway-active-node-v1';
const SESSION_NODE_TOKENS_KEY = 'operon:gateway-node-tokens-v1';

const HASH_TOKEN_PARAM = 'gatewayToken';
const HASH_URL_PARAM = 'gatewayUrl';
const HASH_PORT_PARAM = 'gatewayPort';
const HASH_NAME_PARAM = 'nodeName';

export interface GatewayNode {
  allowInsecureHttp?: boolean;
  baseUrl: string;
  createdAt: string;
  id: string;
  lastUsedAt?: string;
  name: string;
  rememberToken?: boolean;
  token?: string;
}

export interface UpsertGatewayNodeInput {
  allowInsecureHttp?: boolean;
  baseUrl: string;
  id?: string;
  name: string;
  rememberToken?: boolean;
  token?: string;
}

export type GatewayUrlValidationResult =
  | { baseUrl: string; isLoopback: boolean; ok: true }
  | {
      code:
        | 'insecure_remote'
        | 'invalid_format'
        | 'invalid_scheme'
        | 'unsafe_components';
      message: string;
      ok: false;
    };

export interface GatewayEnrollmentPayload {
  node: GatewayNode;
  token?: string;
  usedLocalDefault: boolean;
}

export interface ExportGatewayNodesOptions {
  includeTokens?: boolean;
}

export interface ImportGatewayNodesResult {
  added: number;
  skipped: number;
  updated: number;
}

function getStorage(kind: 'local' | 'session'): null | Storage {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '[::1]' ||
    normalized === 'tauri.localhost' ||
    normalized === 'asset.localhost'
  );
}

export function isLoopbackBaseUrl(baseUrl: string): boolean {
  try {
    return isLoopbackHostname(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

/**
 * Validates and normalizes a gateway origin URL (e.g. `https://pc.ts.net`).
 * Rejects embedded credentials, paths beyond `/`, query strings, fragments,
 * and non-loopback `http://` unless `allowInsecureHttp` is explicitly enabled.
 */
export function normalizeGatewayBaseUrl(
  raw: string,
  options?: { allowInsecureHttp?: boolean },
): GatewayUrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      code: 'invalid_format',
      message: 'Gateway URL is required.',
      ok: false,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      code: 'invalid_format',
      message:
        'Enter a valid URL such as https://pc.ts.net or http://127.0.0.1:8765.',
      ok: false,
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      code: 'invalid_scheme',
      message: 'Only http:// and https:// gateway URLs are supported.',
      ok: false,
    };
  }

  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname && parsed.pathname !== '/')
  ) {
    return {
      code: 'unsafe_components',
      message: 'Use an origin URL only (no credentials, path, query, or hash).',
      ok: false,
    };
  }

  const isLoopback = isLoopbackHostname(parsed.hostname);
  if (
    parsed.protocol === 'http:' &&
    !isLoopback &&
    !options?.allowInsecureHttp
  ) {
    return {
      code: 'insecure_remote',
      message:
        'Remote http:// URLs expose Bearer tokens in transit. Use https:// (e.g. Tailscale Serve) or explicitly allow insecure HTTP.',
      ok: false,
    };
  }

  return {
    baseUrl: parsed.origin,
    isLoopback,
    ok: true,
  };
}

/**
 * Resolves a numeric port or base URL string into a normalized origin without trailing slash.
 */
export function resolveGatewayBaseUrl(
  target: number | string = DEFAULT_GATEWAY_PORT,
): string {
  if (typeof target === 'number') {
    return `http://127.0.0.1:${target}`;
  }
  const trimmed = target.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_LOCAL_BASE_URL;
  }
  return trimmed;
}

function createDefaultLocalNode(): GatewayNode {
  return {
    baseUrl: DEFAULT_LOCAL_BASE_URL,
    createdAt: '2026-01-01T00:00:00.000Z',
    id: DEFAULT_LOCAL_NODE_ID,
    name: 'Local',
    rememberToken: false,
  };
}

function readStoredNodes(): GatewayNode[] {
  const storage = getStorage('local');
  if (!storage) return [];
  try {
    const raw = storage.getItem(GATEWAY_NODES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const nodes: GatewayNode[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      const rawUrl =
        typeof item.baseUrl === 'string' ? item.baseUrl.trim() : '';
      const allowInsecureHttp = Boolean(item.allowInsecureHttp);
      if (!id || id === DEFAULT_LOCAL_NODE_ID || !name || !rawUrl) continue;
      const validated = normalizeGatewayBaseUrl(rawUrl, { allowInsecureHttp });
      if (!validated.ok) continue;
      nodes.push({
        ...(allowInsecureHttp ? { allowInsecureHttp: true } : {}),
        baseUrl: validated.baseUrl,
        createdAt:
          typeof item.createdAt === 'string'
            ? item.createdAt
            : new Date().toISOString(),
        id,
        ...(typeof item.lastUsedAt === 'string'
          ? { lastUsedAt: item.lastUsedAt }
          : {}),
        name,
        rememberToken: Boolean(item.rememberToken),
        ...(item.rememberToken &&
        typeof item.token === 'string' &&
        item.token.trim()
          ? { token: item.token.trim() }
          : {}),
      });
    }
    return nodes;
  } catch {
    return [];
  }
}

function writeStoredNodes(nodes: GatewayNode[]): void {
  const storage = getStorage('local');
  if (!storage) return;
  try {
    const remoteOnly = nodes
      .filter((node) => node.id !== DEFAULT_LOCAL_NODE_ID)
      .map((node) => ({
        ...node,
        ...(node.rememberToken && node.token
          ? { token: node.token }
          : { token: undefined }),
      }));
    storage.setItem(GATEWAY_NODES_STORAGE_KEY, JSON.stringify(remoteOnly));
  } catch {
    // Ignore storage quota or privacy-mode restrictions.
  }
}

function readSessionTokenMap(): Record<string, string> {
  const storage = getStorage('session');
  if (!storage) return {};
  try {
    const raw = storage.getItem(SESSION_NODE_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeSessionToken(nodeId: string, token: string | undefined): void {
  const storage = getStorage('session');
  if (!storage) return;
  try {
    const map = readSessionTokenMap();
    const clean = token?.trim();
    const nextMap = clean
      ? { ...map, [nodeId]: clean }
      : Object.fromEntries(
          Object.entries(map).filter(([key]) => key !== nodeId),
        );
    if (Object.keys(nextMap).length === 0) {
      storage.removeItem(SESSION_NODE_TOKENS_KEY);
    } else {
      storage.setItem(SESSION_NODE_TOKENS_KEY, JSON.stringify(nextMap));
    }
  } catch {
    // Ignore storage errors.
  }
}

function readSessionToken(nodeId: string): string | undefined {
  const clean = readSessionTokenMap()[nodeId]?.trim();
  return clean || undefined;
}

function generateNodeId(name: string): string {
  const slug = name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 24);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${slug || 'node'}-${rand}`;
}

export function listGatewayNodes(): GatewayNode[] {
  return [createDefaultLocalNode(), ...readStoredNodes()];
}

export function getGatewayNodeToken(nodeId: string): string | undefined {
  if (nodeId === DEFAULT_LOCAL_NODE_ID) {
    return readWebStoredGatewayToken();
  }
  const node = readStoredNodes().find((item) => item.id === nodeId);
  return readSessionToken(nodeId) ?? node?.token?.trim() ?? undefined;
}

export function isGatewayNodeTokenRemembered(nodeId: string): boolean {
  if (nodeId === DEFAULT_LOCAL_NODE_ID) return false;
  const node = readStoredNodes().find((item) => item.id === nodeId);
  return Boolean(node?.rememberToken && node.token);
}

export function getActiveGatewayNodeId(): string {
  const storage = getStorage('local');
  const raw = storage?.getItem(ACTIVE_GATEWAY_NODE_KEY)?.trim();
  if (!raw || raw === DEFAULT_LOCAL_NODE_ID) {
    return DEFAULT_LOCAL_NODE_ID;
  }
  const exists = readStoredNodes().some((node) => node.id === raw);
  return exists ? raw : DEFAULT_LOCAL_NODE_ID;
}

export function setActiveGatewayNode(id: string): GatewayNode {
  const storage = getStorage('local');
  const target =
    listGatewayNodes().find((node) => node.id === id) ??
    createDefaultLocalNode();
  try {
    if (target.id === DEFAULT_LOCAL_NODE_ID) {
      storage?.removeItem(ACTIVE_GATEWAY_NODE_KEY);
    } else {
      storage?.setItem(ACTIVE_GATEWAY_NODE_KEY, target.id);
    }
  } catch {
    // Ignore storage errors.
  }
  setGatewayAuthRequired(false);
  return target;
}

export function getActiveGatewayNode(): GatewayNode {
  const activeId = getActiveGatewayNodeId();
  return (
    listGatewayNodes().find((node) => node.id === activeId) ??
    createDefaultLocalNode()
  );
}

export function getActiveGatewayBaseUrl(): string {
  return getActiveGatewayNode().baseUrl;
}

export function resolveActiveGatewayToken(): string | undefined {
  const active = getActiveGatewayNode();
  return getGatewayNodeToken(active.id);
}

export function setGatewayNodeToken(
  nodeId: string,
  token: string,
  options?: { remember?: boolean },
): void {
  const clean = token.trim();
  if (nodeId === DEFAULT_LOCAL_NODE_ID) {
    if (clean) {
      writeWebStoredGatewayToken(clean);
    } else {
      clearStoredWebGatewayToken();
    }
    setGatewayAuthRequired(false);
    return;
  }

  const nodes = readStoredNodes();
  const idx = nodes.findIndex((item) => item.id === nodeId);
  const current = nodes[idx];
  if (!current) return;
  const remember = options?.remember ?? Boolean(current.rememberToken);

  if (!clean) {
    writeSessionToken(nodeId, undefined);
    nodes[idx] = { ...current, rememberToken: remember, token: undefined };
    writeStoredNodes(nodes);
    return;
  }

  if (remember) {
    writeSessionToken(nodeId, undefined);
    nodes[idx] = { ...current, rememberToken: true, token: clean };
  } else {
    writeSessionToken(nodeId, clean);
    nodes[idx] = { ...current, rememberToken: false, token: undefined };
  }
  writeStoredNodes(nodes);
  setGatewayAuthRequired(false);
}

export function clearGatewayNodeToken(nodeId: string): void {
  setGatewayNodeToken(nodeId, '');
}

export function upsertGatewayNode(input: UpsertGatewayNodeInput): GatewayNode {
  const allowInsecureHttp = Boolean(input.allowInsecureHttp);
  const validated = normalizeGatewayBaseUrl(input.baseUrl, {
    allowInsecureHttp,
  });
  if (!validated.ok) {
    throw new Error(validated.message);
  }
  const cleanName = input.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Node name is required.');
  }

  if (
    input.id === DEFAULT_LOCAL_NODE_ID ||
    validated.baseUrl === DEFAULT_LOCAL_BASE_URL
  ) {
    if (input.token !== undefined) {
      setGatewayNodeToken(DEFAULT_LOCAL_NODE_ID, input.token);
    }
    return createDefaultLocalNode();
  }

  const nodes = readStoredNodes();
  const existingIdx = input.id
    ? nodes.findIndex((item) => item.id === input.id)
    : nodes.findIndex((item) => item.baseUrl === validated.baseUrl);
  const now = new Date().toISOString();

  const existing = existingIdx === -1 ? undefined : nodes[existingIdx];
  if (existing) {
    const rememberToken =
      input.rememberToken ?? Boolean(existing.rememberToken);
    const updated: GatewayNode = {
      ...(allowInsecureHttp ? { allowInsecureHttp: true } : {}),
      baseUrl: validated.baseUrl,
      createdAt: existing.createdAt,
      id: existing.id,
      lastUsedAt: now,
      name: cleanName,
      rememberToken,
      ...(existing.token ? { token: existing.token } : {}),
    };
    nodes[existingIdx] = updated;
    writeStoredNodes(nodes);
    if (input.token !== undefined) {
      setGatewayNodeToken(updated.id, input.token, { remember: rememberToken });
    } else if (!rememberToken && existing.token) {
      setGatewayNodeToken(updated.id, existing.token, { remember: false });
    }
    return updated;
  }

  const rememberToken = input.rememberToken ?? !validated.isLoopback;
  const created: GatewayNode = {
    ...(allowInsecureHttp ? { allowInsecureHttp: true } : {}),
    baseUrl: validated.baseUrl,
    createdAt: now,
    id: input.id?.trim() || generateNodeId(cleanName),
    name: cleanName,
    rememberToken,
  };
  nodes.push(created);
  writeStoredNodes(nodes);
  if (input.token !== undefined && input.token.trim()) {
    setGatewayNodeToken(created.id, input.token, { remember: rememberToken });
  }
  return created;
}

export function removeGatewayNode(id: string): boolean {
  if (id === DEFAULT_LOCAL_NODE_ID) return false;
  const nodes = readStoredNodes();
  const next = nodes.filter((node) => node.id !== id);
  if (next.length === nodes.length) return false;
  writeStoredNodes(next);
  writeSessionToken(id, undefined);
  if (getActiveGatewayNodeId() === id) {
    setActiveGatewayNode(DEFAULT_LOCAL_NODE_ID);
  }
  return true;
}

export function resetGatewayNodeRegistry(): void {
  const local = getStorage('local');
  const session = getStorage('session');
  try {
    local?.removeItem(GATEWAY_NODES_STORAGE_KEY);
    local?.removeItem(ACTIVE_GATEWAY_NODE_KEY);
    session?.removeItem(SESSION_NODE_TOKENS_KEY);
  } catch {
    // Ignore storage errors.
  }
  clearStoredWebGatewayToken();
  setGatewayAuthRequired(false);
}

export function exportGatewayNodesJson(
  options?: ExportGatewayNodesOptions,
): string {
  const includeTokens = Boolean(options?.includeTokens);
  const remoteNodes = readStoredNodes().map((node) => {
    const token = includeTokens ? getGatewayNodeToken(node.id) : undefined;
    return {
      ...(node.allowInsecureHttp ? { allowInsecureHttp: true } : {}),
      baseUrl: node.baseUrl,
      name: node.name,
      ...(includeTokens && token ? { rememberToken: true, token } : {}),
    };
  });
  return JSON.stringify({ nodes: remoteNodes, version: 1 }, null, 2);
}

export function importGatewayNodesJson(raw: string): ImportGatewayNodesResult {
  const parsed = JSON.parse(raw) as unknown;
  let list: null | unknown[] = null;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as { nodes?: unknown }).nodes)
  ) {
    list = (parsed as { nodes: unknown[] }).nodes;
  }
  if (!list) {
    throw new Error('Invalid JSON format: expected { "nodes": [...] }.');
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const item of list) {
    if (!item || typeof item !== 'object') {
      skipped += 1;
      continue;
    }
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const baseUrl = typeof rec.baseUrl === 'string' ? rec.baseUrl.trim() : '';
    const allowInsecureHttp = Boolean(rec.allowInsecureHttp);
    if (!name || !baseUrl) {
      skipped += 1;
      continue;
    }
    const validated = normalizeGatewayBaseUrl(baseUrl, { allowInsecureHttp });
    if (!validated.ok) {
      skipped += 1;
      continue;
    }
    const existed = listGatewayNodes().some(
      (node) => node.baseUrl === validated.baseUrl,
    );
    upsertGatewayNode({
      allowInsecureHttp,
      baseUrl: validated.baseUrl,
      name,
      rememberToken:
        typeof rec.rememberToken === 'boolean'
          ? rec.rememberToken
          : !validated.isLoopback,
      ...(typeof rec.token === 'string' && rec.token.trim()
        ? { token: rec.token.trim() }
        : {}),
    });
    if (existed) {
      updated += 1;
    } else {
      added += 1;
    }
  }

  return { added, skipped, updated };
}

function stripHashParams(params: URLSearchParams, keys: string[]): void {
  try {
    for (const key of keys) {
      params.delete(key);
    }
    const nextHash = params.toString();
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash ? `#${nextHash}` : ''}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    // Ignore history API errors in restricted frames.
  }
}

/**
 * Extracts enrollment parameters from the URL `#` hash so tokens never reach
 * web server logs or Referer headers, then strips the consumed keys immediately.
 *
 * - `#gatewayToken=<tok>` alone preserves `opn web` sessionStorage semantics.
 * - `#gatewayUrl=...&gatewayToken=...&nodeName=...` (or `#gatewayPort=...`)
 *   validates the URL (blocking insecure remote `http://`), enrolls the node,
 *   and sets it active.
 */
export function consumeHashGatewayEnrollment():
  | GatewayEnrollmentPayload
  | undefined {
  if (typeof window === 'undefined') return undefined;
  const hash = window.location.hash;
  if (!hash) return undefined;

  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(rawHash);
  const token = params.get(HASH_TOKEN_PARAM)?.trim() || undefined;
  const rawUrl = params.get(HASH_URL_PARAM)?.trim() || undefined;
  const rawPort = params.get(HASH_PORT_PARAM)?.trim() || undefined;
  const rawName = params.get(HASH_NAME_PARAM)?.trim() || undefined;

  if (!token && !rawUrl && !rawPort && !rawName) {
    return undefined;
  }

  const consumedKeys = [
    HASH_TOKEN_PARAM,
    HASH_URL_PARAM,
    HASH_PORT_PARAM,
    HASH_NAME_PARAM,
  ];

  // Backward-compatible local token-only handoff (`opn web`).
  if (!rawUrl && !rawPort && !rawName) {
    if (!token) return undefined;
    writeWebStoredGatewayToken(token);
    setGatewayAuthRequired(false);
    stripHashParams(params, [HASH_TOKEN_PARAM]);
    return {
      node: createDefaultLocalNode(),
      token,
      usedLocalDefault: true,
    };
  }

  let candidateUrl = rawUrl;
  if (!candidateUrl && rawPort) {
    const portNum = Number(rawPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65_535) {
      stripHashParams(params, consumedKeys);
      return undefined;
    }
    candidateUrl = `http://127.0.0.1:${portNum}`;
  }

  // Always strip secrets from the address bar even when validation fails.
  stripHashParams(params, consumedKeys);

  if (!candidateUrl) {
    return undefined;
  }

  const validated = normalizeGatewayBaseUrl(candidateUrl, {
    allowInsecureHttp: false,
  });
  if (!validated.ok) {
    return undefined;
  }

  const defaultName = validated.isLoopback
    ? 'Local'
    : new URL(validated.baseUrl).hostname;
  const node = upsertGatewayNode({
    baseUrl: validated.baseUrl,
    name: rawName || defaultName,
    rememberToken: !validated.isLoopback,
    ...(token ? { token } : {}),
  });
  setActiveGatewayNode(node.id);

  return {
    node,
    token,
    usedLocalDefault: node.id === DEFAULT_LOCAL_NODE_ID,
  };
}
