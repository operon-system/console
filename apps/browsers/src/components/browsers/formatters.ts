import type { SchemaSelectOption } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { PoolProxyRecord } from '../../api/proxies';

import { $t } from '../../locales';

/** Returns true when a profile has either an inline proxy URI or a linked proxy pool entry. */
export function isProfileProxied(profile: {
  proxy?: null | string;
  proxyId?: null | string;
}): boolean {
  return Boolean(profile.proxy?.trim() || profile.proxyId?.trim());
}

/** Masks embedded `user:pass@` credentials before rendering proxy endpoints in table cells. */
export function formatProxyDisplay(raw?: null | string): string {
  const value = raw?.trim();
  if (!value) {
    return '';
  }
  return value.replace(/:\/\/[^/@]+@/, '://***@');
}

export type PoolProxyLookup =
  | ReadonlyMap<string, PoolProxyRecord>
  | readonly PoolProxyRecord[];

/** Indexes pool proxies by id for O(1) lookups across table cells and filters. */
export function buildPoolProxyMap(
  poolProxies: readonly PoolProxyRecord[],
): Map<string, PoolProxyRecord> {
  const map = new Map<string, PoolProxyRecord>();
  for (const item of poolProxies) {
    map.set(item.id, item);
  }
  return map;
}

/** Collects deduplicated workspace groups (case-insensitive) and lowercase tag suggestions sorted by usage count. */
export function collectWorkspaceGroupAndTagStats(
  profiles: readonly BrowserProfileRecord[],
): {
  groupOptions: SchemaSelectOption[];
  tagSuggestions: SchemaSelectOption[];
} {
  const groupCounts = new Map<string, { count: number; label: string }>();
  const tagCounts = new Map<string, number>();

  for (const profile of profiles) {
    const rawGroup = profile.groupName?.trim() || 'default';
    const groupKey = rawGroup.toLowerCase();
    const existingGroup = groupCounts.get(groupKey);
    if (existingGroup) {
      existingGroup.count += 1;
    } else {
      groupCounts.set(groupKey, { count: 1, label: rawGroup });
    }

    for (const rawTag of profile.tags ?? []) {
      const tag = rawTag.trim().toLowerCase();
      if (!tag) continue;
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  if (!groupCounts.has('default')) {
    groupCounts.set('default', { count: 0, label: 'default' });
  }

  const groupOptions: SchemaSelectOption[] = [...groupCounts.entries()]
    .toSorted(([aKey, aVal], [bKey, bVal]) => {
      if (aKey === 'default') return -1;
      if (bKey === 'default') return 1;
      return bVal.count - aVal.count || aVal.label.localeCompare(bVal.label);
    })
    .map(([, entry]) => ({
      badge: entry.count > 0 ? String(entry.count) : undefined,
      label: entry.label,
      value: entry.label,
    }));

  const tagSuggestions: SchemaSelectOption[] = [...tagCounts.entries()]
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({
      badge: String(count),
      label: tag,
      value: tag,
    }));

  return { groupOptions, tagSuggestions };
}

export function findPoolProxy(
  poolProxies: PoolProxyLookup,
  proxyId: string,
): PoolProxyRecord | undefined {
  return poolProxies instanceof Map
    ? poolProxies.get(proxyId)
    : (poolProxies as readonly PoolProxyRecord[]).find(
        (item) => item.id === proxyId,
      );
}

/** Resolves the display label for either an inline proxy URI or a proxy pool entry. */
export function resolveProfileProxyLabel(
  profile: { proxy?: null | string; proxyId?: null | string },
  poolProxies: PoolProxyLookup = [],
): string {
  const inline = formatProxyDisplay(profile.proxy);
  if (inline) {
    return inline;
  }
  const proxyId = profile.proxyId?.trim();
  if (!proxyId) {
    return '';
  }
  const pooled = findPoolProxy(poolProxies, proxyId);
  if (pooled) {
    return (
      formatProxyDisplay(pooled.displayUri) ||
      `${pooled.protocol}://${pooled.host}:${pooled.port}` ||
      pooled.name?.trim() ||
      proxyId
    );
  }
  return proxyId;
}

/** Normalizes SQLite UTC timestamps (`YYYY-MM-DD HH:MM:SS`) or ISO strings into local display text. */
export function formatBrowserTimestamp(raw?: null | string): string {
  const value = raw?.trim();
  if (!value) {
    return '';
  }
  const normalized = value.includes('T')
    ? value
    : `${value.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString();
}

/** Formats active or last recorded browser activity into a concise flat status label and full tooltip. */
export function formatActivityDisplay(profile: BrowserProfileRecord): {
  label: string;
  title: string;
} {
  const activeUrl = profile.activeUrl?.trim() || '';
  const activeTitle = profile.activeTitle?.trim() || '';
  const lastAt = profile.lastActivityAt?.trim() || '';
  if (!profile.isRunning && !activeUrl && !activeTitle && !lastAt) {
    return { label: '', title: '' };
  }
  const tabsNote =
    profile.tabCount && profile.tabCount > 1
      ? ` ${$t('browsers.activity_tabs_note', { count: profile.tabCount })}`
      : '';
  const timeSuffix = !profile.isRunning && lastAt ? ` · ${lastAt}` : '';

  if (activeUrl) {
    if (
      activeUrl === 'about:blank' ||
      activeUrl.startsWith('chrome://newtab') ||
      activeUrl.startsWith('edge://newtab')
    ) {
      return {
        label: $t('browsers.activity_new_tab'),
        title: `${activeTitle || $t('browsers.activity_new_tab')}${tabsNote}${timeSuffix}`,
      };
    }
    let target: string;
    try {
      const parsed = new URL(activeUrl);
      const pathname = parsed.pathname === '/' ? '' : parsed.pathname;
      target = parsed.host ? `${parsed.host}${pathname}` : activeUrl;
    } catch {
      target = activeUrl.replace(/^https?:\/\//i, '');
    }
    return {
      label: profile.isRunning
        ? $t('browsers.activity_browsing', { target })
        : target,
      title: `${activeTitle ? `${activeTitle} · ` : ''}${activeUrl}${tabsNote}${timeSuffix}`,
    };
  }

  if (activeTitle) {
    return {
      label: activeTitle,
      title: `${activeTitle}${tabsNote}${timeSuffix}`,
    };
  }

  if (profile.isRunning) {
    return {
      label: $t('browsers.activity_running'),
      title: profile.debuggingPort ? `:${profile.debuggingPort}` : profile.id,
    };
  }

  return {
    label: $t('browsers.activity_event_session_stop'),
    title: lastAt,
  };
}

/** Formats profile startup URLs into a comma-separated string. */
export function formatStartupUrlsDisplay(profile: {
  startupUrls?: string[];
}): string {
  return (profile.startupUrls ?? []).filter(Boolean).join(', ');
}

/** Formats profile startup flags into a space-separated CLI string. */
export function formatStartupFlagsDisplay(profile: {
  startupFlags?: string[];
}): string {
  return (profile.startupFlags ?? []).filter(Boolean).join(' ');
}

/** Formats fingerprint screen width and height into `WxH`. */
export function formatScreenResolution(profile: {
  fingerprintConfig?: {
    screenHeight?: null | number;
    screenWidth?: null | number;
  };
}): string {
  const width = profile.fingerprintConfig?.screenWidth;
  const height = profile.fingerprintConfig?.screenHeight;
  if (!width || !height) {
    return '';
  }
  return `${width}×${height}`;
}

/** Formats emulated browser brand and major version. */
export function formatBrandDisplay(profile: {
  fingerprintConfig?: {
    brand?: null | string;
    brandVersion?: null | string;
  };
}): string {
  const brand = profile.fingerprintConfig?.brand?.trim() || '';
  const version = profile.fingerprintConfig?.brandVersion?.trim() || '';
  return [brand, version].filter(Boolean).join(' ');
}

/** Translates WebRTC mode keys to localized display labels. */
export function formatWebrtcModeLabel(mode?: null | string): string {
  switch (mode?.trim()) {
    case 'disabled': {
      return $t('browsers.webrtc_disabled');
    }
    case 'proxy_shielded': {
      return $t('browsers.webrtc_proxy_shielded');
    }
    case 'default': {
      return $t('browsers.webrtc_default');
    }
    default: {
      return $t('browsers.detail_auto');
    }
  }
}
