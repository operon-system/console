import type { TableFilterField } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { PoolProxyRecord } from '../../api/proxies';

import {
  createBrowserFilterFields,
  formatActivityDisplay,
  formatBrandDisplay,
  formatBrowserTimestamp,
  formatScreenResolution,
  formatStartupFlagsDisplay,
  formatStartupUrlsDisplay,
  resolveProfileProxyLabel,
} from './columns';

function buildProfileTaxonomySignature(
  items: readonly BrowserProfileRecord[],
): string {
  const parts: string[] = [];
  for (const b of items) {
    const fp = b.fingerprintConfig;
    parts.push(
      `${b.groupName}|${b.tags.join(',')}|${b.extensions.join(',')}|${b.runtimeVersion ?? ''}|${b.proxyId ?? ''}|${b.proxy ?? ''}|${b.timezone ?? ''}|${b.isDefault ? '1' : '0'}|${b.debuggingPort ?? ''}|${b.pid ?? ''}|${fp?.osPlatform ?? ''}|${fp?.osVersion ?? ''}|${fp?.lang ?? ''}|${fp?.webrtcMode ?? ''}|${fp?.noiseLevel ?? ''}|${fp?.hardwareConcurrency ?? ''}|${fp?.deviceMemoryGb ?? ''}|${fp?.screenWidth ?? ''}x${fp?.screenHeight ?? ''}|${fp?.brand ?? ''}`,
    );
  }
  return parts.join('\n');
}

export function createProfilesFilterCache() {
  let lastFilterSignature = '';
  let cachedFilterFields: TableFilterField[] = createBrowserFilterFields(
    [],
    new Map(),
  );

  return (
    items: readonly BrowserProfileRecord[],
    proxies: readonly PoolProxyRecord[],
    poolProxyMap: Map<string, PoolProxyRecord>,
  ): TableFilterField[] => {
    const proxySig = proxies
      .map((p) => `${p.id}:${p.protocol}:${p.host}:${p.port}:${p.displayUri}`)
      .join(';');
    const nextSig = `${proxySig}#${buildProfileTaxonomySignature(items)}`;
    if (nextSig !== lastFilterSignature) {
      lastFilterSignature = nextSig;
      cachedFilterFields = createBrowserFilterFields(items, poolProxyMap);
    }
    return cachedFilterFields;
  };
}

export function createProfilesSearchCache(
  getPoolProxyMap: () => Map<string, PoolProxyRecord>,
) {
  let cache = new WeakMap<BrowserProfileRecord, string>();

  function invalidate() {
    cache = new WeakMap();
  }

  function getHaystack(b: BrowserProfileRecord): string {
    let cached = cache.get(b);
    if (cached === undefined) {
      const fp = b.fingerprintConfig;
      cached = [
        b.name,
        b.id,
        b.groupName,
        resolveProfileProxyLabel(b, getPoolProxyMap()),
        b.activeUrl,
        b.activeTitle,
        b.debuggingPort ? String(b.debuggingPort) : '',
        b.pid ? String(b.pid) : '',
        b.proxyForwardPort ? String(b.proxyForwardPort) : '',
        fp?.seed ? String(fp.seed) : '',
        fp?.osPlatform,
        fp?.osVersion,
        fp?.lang,
        fp?.webrtcMode,
        fp?.noiseLevel,
        formatBrandDisplay(b),
        b.userAgent,
        b.runtimeVersion,
        formatStartupUrlsDisplay(b),
        formatStartupFlagsDisplay(b),
        formatScreenResolution(b),
        fp?.acceptLang,
        b.wsUrl,
        b.timezone,
        ...b.tags,
        ...b.extensions,
      ]
        .filter(Boolean)
        .join('\0')
        .toLowerCase();
      cache.set(b, cached);
    }
    return cached;
  }

  return { getHaystack, invalidate };
}

export function createProfileDisplayCaches(
  getPoolProxyMap?: () => Map<string, PoolProxyRecord>,
) {
  const activityDisplayCache = new WeakMap<
    BrowserProfileRecord,
    ReturnType<typeof formatActivityDisplay>
  >();
  let proxyLabelCache = new WeakMap<BrowserProfileRecord, string>();
  const timestampFormatCache = new Map<string, string>();

  function invalidateProxyLabels() {
    proxyLabelCache = new WeakMap();
  }

  function getRowProxyLabel(profile: BrowserProfileRecord): string {
    let cached = proxyLabelCache.get(profile);
    if (cached === undefined) {
      cached = resolveProfileProxyLabel(profile, getPoolProxyMap?.() ?? []);
      proxyLabelCache.set(profile, cached);
    }
    return cached;
  }

  function getRowActivityDisplay(profile: BrowserProfileRecord) {
    let cached = activityDisplayCache.get(profile);
    if (!cached) {
      cached = formatActivityDisplay(profile);
      activityDisplayCache.set(profile, cached);
    }
    return cached;
  }

  function formatRowTimestamp(raw?: null | string): string {
    const key = raw?.trim();
    if (!key) {
      return '';
    }
    let cached = timestampFormatCache.get(key);
    if (cached === undefined) {
      cached = formatBrowserTimestamp(key);
      if (timestampFormatCache.size >= 500) {
        timestampFormatCache.clear();
      }
      timestampFormatCache.set(key, cached);
    }
    return cached;
  }

  return {
    formatRowTimestamp,
    getRowActivityDisplay,
    getRowProxyLabel,
    invalidateProxyLabels,
  };
}
