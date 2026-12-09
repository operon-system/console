import type { BatchCreateBrowsersInput } from '../../api/browsers';

import { normalizeSharedInputs } from './browser-profile-payload';

export const BATCH_MAX_COUNT = 50;
export const BATCH_DEFAULT_COUNT = 5;
export const BATCH_QUICK_COUNTS = [5, 10, 25, 50] as const;

export interface ParsedProxyList {
  invalid: Array<{ line: number; value: string }>;
  total: number;
  valid: string[];
}

export interface BatchCreateSubmitPayload {
  input: Omit<BatchCreateBrowsersInput, 'workspaceId'>;
  launchAfterCreate: boolean;
}

const PROXY_SCHEME_RE = /^(?:https?|socks5h?):\/\/(.+)$/i;

/**
 * Validates one proxy line against the backend URI rules (`http`, `https`, `socks5`, `socks5h`).
 */
export function isValidProxyLine(raw: string): boolean {
  const match = PROXY_SCHEME_RE.exec(raw.trim());
  if (!match?.[1]) return false;
  const rest = match[1];
  if (!rest || rest.startsWith('@') || rest.endsWith('@') || /\s/.test(rest)) {
    return false;
  }
  const hostPart = rest.includes('@')
    ? rest.slice(rest.lastIndexOf('@') + 1)
    : rest;
  return Boolean(hostPart) && !hostPart.startsWith(':');
}

/**
 * Parses a multi-line proxy list and returns valid URIs alongside any offending line numbers.
 */
export function parseProxyLines(raw: unknown): ParsedProxyList {
  const lines = String(raw ?? '').split(/\r?\n/);
  const valid: string[] = [];
  const invalid: Array<{ line: number; value: string }> = [];

  for (const [idx, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (isValidProxyLine(trimmed)) {
      valid.push(trimmed);
    } else {
      invalid.push({ line: idx + 1, value: trimmed });
    }
  }

  return {
    invalid,
    total: valid.length + invalid.length,
    valid,
  };
}

/**
 * Generates a compact live preview of how backend batch profile names will look.
 */
export function formatBatchNamePreview(
  rawPrefix: unknown,
  fallbackPrefix: string,
  rawCount: unknown,
): string {
  const cleanPrefix = String(rawPrefix ?? '').trim() || fallbackPrefix;
  const parsed = Math.trunc(Number(rawCount) || 1);
  const clamped = Math.max(1, Math.min(BATCH_MAX_COUNT, parsed));
  if (clamped === 1) {
    return `${cleanPrefix} ••••-1`;
  }
  return `${cleanPrefix} ••••-1 → ${cleanPrefix} ••••-${clamped}`;
}

export function hasBatchConfiguredProxy(form: Record<string, any>): boolean {
  if (form.proxyMode === 'pool') {
    const pid = String(form.proxyId ?? '').trim();
    return Boolean(pid && pid !== '__none__');
  }
  if (form.proxyMode === 'list') {
    return parseProxyLines(form.proxiesRaw).valid.length > 0;
  }
  return false;
}

export function buildBatchInitialValues(): Record<string, any> {
  return {
    count: BATCH_DEFAULT_COUNT,
    extensionsRaw: '',
    groupName: 'default',
    lang: '__auto__',
    launchAfterCreate: false,
    namePrefix: '',
    osPlatform: 'auto',
    presetId: '__none__',
    proxiesRaw: '',
    proxyId: '__none__',
    proxyMode: 'direct',
    runtimeVersion: '__active__',
    startupUrlsRaw: '',
    tagsRaw: '',
    timezone: '__auto__',
    webrtcMode: 'proxy_shielded',
  };
}

export function buildBatchCreatePayload(
  form: Record<string, any>,
): BatchCreateSubmitPayload {
  const cleanPrefix = String(form.namePrefix ?? '').trim();
  const selectedPoolId =
    form.proxyMode === 'pool' && form.proxyId && form.proxyId !== '__none__'
      ? String(form.proxyId)
      : undefined;
  const parsedProxies =
    form.proxyMode === 'list' ? parseProxyLines(form.proxiesRaw).valid : [];
  const hasProxy = Boolean(selectedPoolId || parsedProxies.length > 0);
  const common = normalizeSharedInputs(
    {
      ...form,
      selectedPresetId: form.presetId,
    },
    hasProxy,
  );
  const cleanLang =
    !form.lang || form.lang === '__auto__' ? undefined : String(form.lang);

  return {
    input: {
      count: Number(form.count),
      extensions: common.extensions.length > 0 ? common.extensions : undefined,
      groupName: common.cleanGroup,
      lang: cleanLang,
      namePrefix: cleanPrefix || undefined,
      osPlatform: String(form.osPlatform || 'auto'),
      preset: common.cleanPreset,
      proxies: parsedProxies.length > 0 ? parsedProxies : undefined,
      proxyId: selectedPoolId,
      runtimeVersion: common.cleanRuntime ?? undefined,
      startupUrls:
        common.startupUrls.length > 0 ? common.startupUrls : undefined,
      tags: common.tags.length > 0 ? common.tags : undefined,
      timezone: common.cleanTz || undefined,
      webrtcMode: String(form.webrtcMode || 'proxy_shielded'),
    },
    launchAfterCreate: Boolean(form.launchAfterCreate),
  };
}
