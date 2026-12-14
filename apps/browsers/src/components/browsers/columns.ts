import type {
  SchemaSelectOption,
  TableFilterField,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { PoolProxyRecord } from '../../api/proxies';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Activity,
  CircleDot,
  Clock,
  Cpu,
  Globe,
  HardDrive,
  History,
  Languages,
  Laptop,
  Monitor,
  Puzzle,
  Radio,
  Server,
  Shield,
  SlidersHorizontal,
  Star,
  Wifi,
  Wrench,
} from '@lucide/vue';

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

function findPoolProxy(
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

export const DEFAULT_BROWSER_COLUMN_VISIBILITY: Record<string, boolean> = {
  acceptLang: false,
  brand: false,
  cpuCores: false,
  createdAt: false,
  debuggingPort: false,
  devicePixelRatio: false,
  extensions: false,
  id: false,
  isDefault: false,
  memoryGb: false,
  noiseLevel: false,
  osVersion: false,
  pid: false,
  proxyForwardPort: false,
  runtimeVersion: false,
  screenResolution: false,
  seed: false,
  startupFlags: false,
  startupUrls: false,
  tabCount: false,
  tags: false,
  timezone: false,
  updatedAt: false,
  userAgent: false,
  webrtcMode: false,
  wsUrl: false,
};

export function createBrowserSortExtractors(
  getPoolProxies?: () => PoolProxyLookup,
): Record<string, (row: BrowserProfileRecord) => number | string> {
  return {
    acceptLang: (b) => b.fingerprintConfig?.acceptLang?.trim() || '',
    activity: (b) => b.activeUrl || b.activeTitle || '',
    brand: (b) => formatBrandDisplay(b),
    cpuCores: (b) => b.fingerprintConfig?.hardwareConcurrency ?? 8,
    createdAt: (b) => b.createdAt || '',
    debuggingPort: (b) => b.debuggingPort ?? 0,
    devicePixelRatio: (b) => b.fingerprintConfig?.devicePixelRatio ?? 0,
    extensions: (b) => b.extensions.length,
    groupName: (b) => b.groupName?.trim() || 'default',
    id: (b) => b.id,
    isDefault: (b) => (b.isDefault ? 1 : 0),
    lang: (b) => b.fingerprintConfig?.lang?.trim() || '',
    lastActivityAt: (b) => b.lastActivityAt || '',
    memoryGb: (b) => b.fingerprintConfig?.deviceMemoryGb ?? 16,
    name: (b) => b.name || '',
    noiseLevel: (b) => b.fingerprintConfig?.noiseLevel?.trim() || '',
    osVersion: (b) => b.fingerprintConfig?.osVersion?.trim() || '',
    pid: (b) => b.pid ?? 0,
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) =>
      resolveProfileProxyLabel(b, getPoolProxies?.() ?? []) ||
      b.proxy?.trim() ||
      '',
    proxyForwardPort: (b) => b.proxyForwardPort ?? 0,
    runtimeVersion: (b) => b.runtimeVersion?.trim() || '',
    screenResolution: (b) => {
      const w = b.fingerprintConfig?.screenWidth ?? 0;
      const h = b.fingerprintConfig?.screenHeight ?? 0;
      return w * 100_000 + h;
    },
    seed: (b) => b.fingerprintConfig?.seed ?? 0,
    startupFlags: (b) => formatStartupFlagsDisplay(b),
    startupUrls: (b) => formatStartupUrlsDisplay(b),
    status: (b) => (b.isRunning ? 'running' : 'stopped'),
    tabCount: (b) => b.tabCount ?? 0,
    tags: (b) => b.tags.join(', '),
    timezone: (b) => b.timezone?.trim() || '',
    updatedAt: (b) => b.updatedAt || '',
    userAgent: (b) => b.userAgent?.trim() || '',
    webrtcMode: (b) => b.fingerprintConfig?.webrtcMode?.trim() || '',
    wsUrl: (b) => b.wsUrl?.trim() || '',
  };
}

export function createBrowserToggleColumns(): VxeColumnToggleConfig[] {
  const columns =
    createBrowsersGridOptions({
      data: [],
      density: 'normal',
      loading: false,
    }).columns ?? [];
  return columns
    .filter((col): col is { field: string; title: string } =>
      Boolean(col.field && col.title),
    )
    .map((col) => ({ field: col.field, title: col.title }));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PROXY_SCHEMES = ['http', 'https', 'socks5', 'socks5h'] as const;

export function extractBrowserActivityBucket(
  profile: BrowserProfileRecord,
): 'browsing' | 'none' | 'recorded' {
  if (profile.activeUrl?.trim()) return 'browsing';
  if (
    profile.isRunning ||
    profile.activeTitle?.trim() ||
    profile.lastActivityAt?.trim()
  ) {
    return 'recorded';
  }
  return 'none';
}

export function extractLastActiveBucket(
  profile: BrowserProfileRecord,
  nowMs = Date.now(),
): '7d' | '24h' | 'none' | 'older' {
  const raw = profile.lastActivityAt?.trim();
  if (!raw) return 'none';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'none';
  const age = Math.max(0, nowMs - ts);
  if (age <= DAY_MS) return '24h';
  if (age <= 7 * DAY_MS) return '7d';
  return 'older';
}

export function extractProxyFacets(
  profile: BrowserProfileRecord,
  poolProxies: PoolProxyLookup = [],
): string[] {
  let raw = profile.proxy?.trim();
  if (!raw && profile.proxyId?.trim()) {
    const proxyId = profile.proxyId.trim();
    const pooled = findPoolProxy(poolProxies, proxyId);
    raw =
      pooled?.displayUri?.trim() ||
      (pooled ? `${pooled.protocol}://${pooled.host}:${pooled.port}` : '') ||
      proxyId;
  }
  if (!raw) return ['direct'];
  const match = /^([a-z0-9]+):\/\//i.exec(raw);
  const scheme = match?.[1]?.toLowerCase();
  return scheme && (PROXY_SCHEMES as readonly string[]).includes(scheme)
    ? ['proxied', scheme]
    : ['proxied'];
}

export function createBrowserFacetExtractors(
  getPoolProxies?: () => PoolProxyLookup,
): Record<
  string,
  (row: BrowserProfileRecord) => string | string[] | undefined
> {
  return {
    activity: (b) => extractBrowserActivityBucket(b),
    brand: (b) => formatBrandDisplay(b) || 'auto',
    cpuCores: (b) => String(b.fingerprintConfig?.hardwareConcurrency ?? 8),
    debuggingPort: (b) =>
      b.debuggingPort ? ['assigned', String(b.debuggingPort)] : ['none'],
    extensions: (b) => (b.extensions.length > 0 ? b.extensions : ['__none__']),
    groupName: (b) => (b.groupName?.trim() || 'default').toLowerCase(),
    isDefault: (b) => (b.isDefault ? 'true' : 'false'),
    lang: (b) => b.fingerprintConfig?.lang?.trim() || 'auto',
    lastActivityAt: (b) => extractLastActiveBucket(b),
    memoryGb: (b) => String(b.fingerprintConfig?.deviceMemoryGb ?? 16),
    noiseLevel: (b) => b.fingerprintConfig?.noiseLevel?.trim() || 'auto',
    osVersion: (b) => b.fingerprintConfig?.osVersion?.trim() || 'auto',
    pid: (b) => (b.pid ? ['active', String(b.pid)] : ['none']),
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) => extractProxyFacets(b, getPoolProxies?.() ?? []),
    runtimeVersion: (b) => b.runtimeVersion?.trim() || 'auto',
    screenResolution: (b) => formatScreenResolution(b) || 'auto',
    status: (b) => (b.isRunning ? 'running' : 'stopped'),
    tags: (b) => {
      const normalized = b.tags
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      return normalized.length > 0 ? normalized : ['__none__'];
    },
    timezone: (b) => b.timezone?.trim() || 'UTC',
    webrtcMode: (b) => b.fingerprintConfig?.webrtcMode?.trim() || 'auto',
  };
}

function buildUniqueFilterOptions(
  values: Iterable<string>,
  formatLabel = (val: string) => val,
  numericSort = false,
) {
  const unique = [...new Set(values)].filter(Boolean);
  unique.sort((a, b) =>
    numericSort
      ? Number(a) - Number(b)
      : a.localeCompare(b, undefined, { numeric: true }),
  );
  return unique.map((value) => ({ label: formatLabel(value), value }));
}

export function createBrowserFilterFields(
  profiles: readonly BrowserProfileRecord[] = [],
  poolProxies: PoolProxyLookup = [],
): TableFilterField[] {
  const detectedSchemes = new Set<string>();
  const activePorts = new Set<string>();
  const activePids = new Set<string>();
  const groups = new Map<string, string>();
  const cpuCores = new Set<string>();
  const memoryGb = new Set<string>();
  const allTags = new Set<string>();
  const allExtensions = new Set<string>();
  const langs = new Set<string>();
  const timezones = new Set<string>();
  const runtimeVersions = new Set<string>();
  const osVersions = new Set<string>();
  const resolutions = new Set<string>();
  const webrtcModes = new Set<string>();
  const noiseLevels = new Set<string>();
  const brands = new Set<string>();
  let hasEmptyTags = false;
  let hasEmptyExtensions = false;

  for (const profile of profiles) {
    for (const part of extractProxyFacets(profile, poolProxies)) {
      if (part !== 'proxied' && part !== 'direct') detectedSchemes.add(part);
    }
    if (profile.debuggingPort) activePorts.add(String(profile.debuggingPort));
    if (profile.pid) activePids.add(String(profile.pid));
    const rawGroup = profile.groupName?.trim() || 'default';
    const groupKey = rawGroup.toLowerCase();
    if (!groups.has(groupKey)) groups.set(groupKey, rawGroup);
    cpuCores.add(String(profile.fingerprintConfig?.hardwareConcurrency ?? 8));
    memoryGb.add(String(profile.fingerprintConfig?.deviceMemoryGb ?? 16));
    langs.add(profile.fingerprintConfig?.lang?.trim() || 'auto');
    timezones.add(profile.timezone?.trim() || 'UTC');
    runtimeVersions.add(profile.runtimeVersion?.trim() || 'auto');
    osVersions.add(profile.fingerprintConfig?.osVersion?.trim() || 'auto');
    resolutions.add(formatScreenResolution(profile) || 'auto');
    webrtcModes.add(profile.fingerprintConfig?.webrtcMode?.trim() || 'auto');
    noiseLevels.add(profile.fingerprintConfig?.noiseLevel?.trim() || 'auto');
    brands.add(formatBrandDisplay(profile) || 'auto');
    const normalizedTags = profile.tags
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (normalizedTags.length > 0) {
      for (const tag of normalizedTags) allTags.add(tag);
    } else {
      hasEmptyTags = true;
    }
    if (profile.extensions.length > 0) {
      for (const ext of profile.extensions) allExtensions.add(ext);
    } else {
      hasEmptyExtensions = true;
    }
  }

  const groupOptions = [...groups.entries()]
    .toSorted((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([value, label]) => ({ label, value }));

  const tagOptions = buildUniqueFilterOptions(allTags);
  if (hasEmptyTags) {
    tagOptions.push({
      label: $t('browsers.browser_filter_tags_empty'),
      value: '__none__',
    });
  }

  const extensionOptions = buildUniqueFilterOptions(allExtensions);
  if (hasEmptyExtensions) {
    extensionOptions.push({
      label: $t('browsers.browser_filter_extensions_empty'),
      value: '__none__',
    });
  }

  const proxyOptions: TableFilterField['options'] = [
    {
      icon: Shield,
      label: $t('browsers.browser_filter_proxied'),
      value: 'proxied',
    },
    {
      icon: Wifi,
      label: $t('browsers.browser_filter_direct'),
      value: 'direct',
    },
    ...PROXY_SCHEMES.filter((scheme) => detectedSchemes.has(scheme)).map(
      (scheme) => ({
        label: scheme.toUpperCase(),
        value: scheme,
      }),
    ),
  ];

  const portOptions: TableFilterField['options'] =
    profiles.length === 0
      ? []
      : [
          { label: $t('browsers.browser_filter_assigned'), value: 'assigned' },
          ...buildUniqueFilterOptions(activePorts, (p) => `:${p}`, true),
          { label: $t('browsers.browser_filter_unassigned'), value: 'none' },
        ];

  const pidOptions: TableFilterField['options'] =
    profiles.length === 0
      ? []
      : [
          { label: $t('browsers.browser_filter_pid_active'), value: 'active' },
          ...buildUniqueFilterOptions(activePids, (p) => p, true),
          { label: $t('browsers.browser_filter_none'), value: 'none' },
        ];

  return [
    {
      columnId: 'status',
      icon: CircleDot,
      options: [
        { label: $t('browsers.status_running'), value: 'running' },
        { label: $t('browsers.status_stopped'), value: 'stopped' },
      ],
      title: $t('browsers.filter_status'),
    },
    {
      columnId: 'activity',
      icon: History,
      options: [
        {
          label: $t('browsers.browser_filter_activity_browsing'),
          value: 'browsing',
        },
        {
          label: $t('browsers.browser_filter_activity_recorded'),
          value: 'recorded',
        },
        { label: $t('browsers.browser_filter_activity_none'), value: 'none' },
      ],
      title: $t('browsers.col_activity'),
    },
    {
      columnId: 'lastActivityAt',
      icon: Clock,
      options: [
        { label: $t('browsers.browser_filter_last_24h'), value: '24h' },
        { label: $t('browsers.browser_filter_last_7d'), value: '7d' },
        { label: $t('browsers.browser_filter_last_older'), value: 'older' },
        { label: $t('browsers.browser_filter_last_never'), value: 'none' },
      ],
      title: $t('browsers.col_last_active'),
    },
    {
      columnId: 'proxy',
      icon: Shield,
      options: proxyOptions,
      title: $t('browsers.filter_proxy'),
    },
    {
      columnId: 'groupName',
      icon: Server,
      options: groupOptions,
      title: $t('browsers.col_group'),
    },
    {
      columnId: 'platform',
      icon: Laptop,
      options: [
        { icon: Laptop, label: 'Windows', value: 'windows' },
        { icon: Laptop, label: 'macOS', value: 'macos' },
        { icon: Laptop, label: 'Linux', value: 'linux' },
      ],
      title: $t('browsers.browser_filter_platform'),
    },
    {
      columnId: 'debuggingPort',
      icon: Globe,
      options: portOptions,
      title: $t('browsers.col_port'),
    },
    {
      columnId: 'pid',
      icon: Activity,
      options: pidOptions,
      title: $t('browsers.col_pid'),
    },
    {
      columnId: 'cpuCores',
      icon: Cpu,
      options: buildUniqueFilterOptions(cpuCores, (c) => `${c}c`, true),
      title: $t('browsers.col_cpu'),
    },
    {
      columnId: 'memoryGb',
      icon: HardDrive,
      options: buildUniqueFilterOptions(memoryGb, (m) => `${m} GB`, true),
      title: $t('browsers.col_ram'),
    },
    {
      columnId: 'tags',
      icon: Star,
      options: tagOptions,
      title: $t('browsers.col_tags'),
    },
    {
      columnId: 'extensions',
      icon: Puzzle,
      options: extensionOptions,
      title: $t('browsers.col_extensions'),
    },
    {
      columnId: 'isDefault',
      icon: Star,
      options: [
        { label: $t('browsers.browser_filter_default_yes'), value: 'true' },
        { label: $t('browsers.browser_filter_default_no'), value: 'false' },
      ],
      title: $t('browsers.col_default'),
    },
    {
      columnId: 'lang',
      icon: Languages,
      options: buildUniqueFilterOptions(langs),
      title: $t('browsers.col_lang'),
    },
    {
      columnId: 'timezone',
      icon: Globe,
      options: buildUniqueFilterOptions(timezones),
      title: $t('browsers.col_timezone'),
    },
    {
      columnId: 'runtimeVersion',
      icon: Wrench,
      options: buildUniqueFilterOptions(runtimeVersions, (val) =>
        val === 'auto' ? $t('browsers.detail_auto') : `v${val}`,
      ),
      title: $t('browsers.col_runtime_version'),
    },
    {
      columnId: 'osVersion',
      icon: Laptop,
      options: buildUniqueFilterOptions(osVersions, (val) =>
        val === 'auto' ? $t('browsers.detail_auto') : val,
      ),
      title: $t('browsers.col_os_version'),
    },
    {
      columnId: 'screenResolution',
      icon: Monitor,
      options: buildUniqueFilterOptions(resolutions, (val) =>
        val === 'auto' ? $t('browsers.detail_auto') : val,
      ),
      title: $t('browsers.col_screen_resolution'),
    },
    {
      columnId: 'webrtcMode',
      icon: Radio,
      options: buildUniqueFilterOptions(webrtcModes, (val) =>
        val === 'auto'
          ? $t('browsers.detail_auto')
          : formatWebrtcModeLabel(val),
      ),
      title: $t('browsers.col_webrtc'),
    },
    {
      columnId: 'noiseLevel',
      icon: SlidersHorizontal,
      options: buildUniqueFilterOptions(noiseLevels, (val) =>
        val === 'auto' ? $t('browsers.detail_auto') : val,
      ),
      title: $t('browsers.col_noise_level'),
    },
    {
      columnId: 'brand',
      icon: Globe,
      options: buildUniqueFilterOptions(brands, (val) =>
        val === 'auto' ? $t('browsers.detail_auto') : val,
      ),
      title: $t('browsers.col_brand'),
    },
  ];
}

export function createBrowsersGridOptions(ctx: {
  data: BrowserProfileRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<BrowserProfileRecord> {
  return {
    checkboxConfig: {
      highlight: true,
    },
    columns: [
      {
        align: 'center',
        fixed: 'left',
        headerAlign: 'center',
        resizable: false,
        type: 'checkbox',
        width: 62,
      },
      {
        field: 'name',
        minWidth: 180,
        slots: { default: 'name' },
        sortable: true,
        title: $t('browsers.col_profile'),
      },
      {
        field: 'status',
        slots: { default: 'status' },
        sortable: true,
        title: $t('browsers.col_status'),
        width: 120,
      },
      {
        field: 'activity',
        minWidth: 220,
        slots: { default: 'activity' },
        sortable: true,
        title: $t('browsers.col_activity'),
      },
      {
        field: 'lastActivityAt',
        slots: { default: 'lastActivityAt' },
        sortable: true,
        title: $t('browsers.col_last_active'),
        width: 164,
      },
      {
        field: 'proxy',
        minWidth: 160,
        slots: { default: 'proxy' },
        sortable: true,
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'groupName',
        slots: { default: 'groupName' },
        sortable: true,
        title: $t('browsers.col_group'),
        width: 120,
      },
      {
        field: 'platform',
        slots: { default: 'platform' },
        sortable: true,
        title: $t('browsers.col_os'),
        width: 136,
      },
      {
        field: 'lang',
        slots: { default: 'lang' },
        sortable: true,
        title: $t('browsers.col_lang'),
        width: 114,
      },
      {
        field: 'seed',
        slots: { default: 'seed' },
        sortable: true,
        title: $t('browsers.col_seed'),
        width: 124,
      },
      {
        field: 'startupUrls',
        minWidth: 200,
        slots: { default: 'startupUrls' },
        sortable: true,
        title: $t('browsers.col_startup_urls'),
      },
      {
        field: 'runtimeVersion',
        slots: { default: 'runtimeVersion' },
        sortable: true,
        title: $t('browsers.col_runtime_version'),
        width: 112,
      },
      {
        field: 'osVersion',
        slots: { default: 'osVersion' },
        sortable: true,
        title: $t('browsers.col_os_version'),
        width: 132,
      },
      {
        field: 'brand',
        minWidth: 176,
        slots: { default: 'brand' },
        sortable: true,
        title: $t('browsers.col_brand'),
      },
      {
        field: 'userAgent',
        minWidth: 220,
        slots: { default: 'userAgent' },
        sortable: true,
        title: $t('browsers.col_user_agent'),
      },
      {
        field: 'cpuCores',
        slots: { default: 'cpuCores' },
        sortable: true,
        title: $t('browsers.col_cpu'),
        width: 84,
      },
      {
        field: 'memoryGb',
        slots: { default: 'memoryGb' },
        sortable: true,
        title: $t('browsers.col_ram'),
        width: 88,
      },
      {
        field: 'screenResolution',
        slots: { default: 'screenResolution' },
        sortable: true,
        title: $t('browsers.col_screen_resolution'),
        width: 132,
      },
      {
        field: 'devicePixelRatio',
        slots: { default: 'devicePixelRatio' },
        sortable: true,
        title: $t('browsers.col_dpr'),
        width: 112,
      },
      {
        field: 'acceptLang',
        minWidth: 140,
        slots: { default: 'acceptLang' },
        sortable: true,
        title: $t('browsers.col_accept_lang'),
      },
      {
        field: 'timezone',
        slots: { default: 'timezone' },
        sortable: true,
        title: $t('browsers.col_timezone'),
        width: 140,
      },
      {
        field: 'webrtcMode',
        slots: { default: 'webrtcMode' },
        sortable: true,
        title: $t('browsers.col_webrtc'),
        width: 136,
      },
      {
        field: 'noiseLevel',
        slots: { default: 'noiseLevel' },
        sortable: true,
        title: $t('browsers.col_noise_level'),
        width: 116,
      },
      {
        field: 'startupFlags',
        minWidth: 180,
        slots: { default: 'startupFlags' },
        sortable: true,
        title: $t('browsers.col_startup_flags'),
      },
      {
        field: 'extensions',
        slots: { default: 'extensions' },
        sortable: true,
        title: $t('browsers.col_extensions'),
        width: 108,
      },
      {
        field: 'tags',
        minWidth: 140,
        slots: { default: 'tags' },
        sortable: true,
        title: $t('browsers.col_tags'),
      },
      {
        field: 'isDefault',
        slots: { default: 'isDefault' },
        sortable: true,
        title: $t('browsers.col_default'),
        width: 108,
      },
      {
        field: 'id',
        slots: { default: 'id' },
        sortable: true,
        title: $t('browsers.col_id'),
        width: 148,
      },
      {
        field: 'tabCount',
        slots: { default: 'tabCount' },
        sortable: true,
        title: $t('browsers.col_tab_count'),
        width: 96,
      },
      {
        field: 'debuggingPort',
        slots: { default: 'debuggingPort' },
        sortable: true,
        title: $t('browsers.col_port'),
        width: 112,
      },
      {
        field: 'wsUrl',
        minWidth: 200,
        slots: { default: 'wsUrl' },
        sortable: true,
        title: $t('browsers.col_ws_url'),
      },
      {
        field: 'pid',
        slots: { default: 'pid' },
        sortable: true,
        title: $t('browsers.col_pid'),
        width: 88,
      },
      {
        field: 'proxyForwardPort',
        slots: { default: 'proxyForwardPort' },
        sortable: true,
        title: $t('browsers.col_proxy_forward_port'),
        width: 156,
      },
      {
        field: 'createdAt',
        slots: { default: 'createdAt' },
        sortable: true,
        title: $t('browsers.col_created_at'),
        width: 164,
      },
      {
        field: 'updatedAt',
        slots: { default: 'updatedAt' },
        sortable: true,
        title: $t('browsers.col_updated_at'),
        width: 164,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
    virtualYConfig: {
      enabled: true,
      gt: 20,
    },
  };
}
