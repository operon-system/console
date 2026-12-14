import type { TableFilterField } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { PoolProxyLookup } from './formatters';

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
import {
  findPoolProxy,
  formatBrandDisplay,
  formatScreenResolution,
  formatStartupFlagsDisplay,
  formatStartupUrlsDisplay,
  formatWebrtcModeLabel,
  resolveProfileProxyLabel,
} from './formatters';

const DAY_MS = 24 * 60 * 60 * 1000;
const PROXY_SCHEMES = ['http', 'https', 'socks5', 'socks5h'] as const;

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
