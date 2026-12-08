import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserRowCallbacks } from './browsers-table-row-actions.vue';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Activity,
  CircleDot,
  Clock,
  Cookie,
  CopyPlus,
  Cpu,
  Eye,
  Globe,
  HardDrive,
  History,
  Laptop,
  Pencil,
  Play,
  Puzzle,
  Server,
  Shield,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  Unlink,
  Wifi,
} from '@lucide/vue';

import { $t } from '../../locales';

export type { BrowserRowCallbacks };

/** Masks embedded `user:pass@` credentials before rendering proxy endpoints in table cells. */
export function formatProxyDisplay(raw?: null | string): string {
  const value = raw?.trim();
  if (!value) {
    return '';
  }
  return value.replace(/:\/\/[^/@]+@/, '://***@');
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

export const DEFAULT_BROWSER_COLUMN_VISIBILITY: Record<string, boolean> = {
  cpuCores: false,
  debuggingPort: false,
  extensions: false,
  id: false,
  isDefault: false,
  memoryGb: false,
  pid: false,
  tags: false,
  timezone: false,
};

export function createBrowserToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'name', title: $t('browsers.col_profile') },
    { field: 'status', title: $t('browsers.col_status') },
    { field: 'activity', title: $t('browsers.col_activity') },
    { field: 'lastActivityAt', title: $t('browsers.col_last_active') },
    { field: 'proxy', title: $t('browsers.col_proxy') },
    { field: 'groupName', title: $t('browsers.col_group') },
    { field: 'platform', title: $t('browsers.col_os') },
    { field: 'id', title: $t('browsers.col_id') },
    { field: 'debuggingPort', title: $t('browsers.col_port') },
    { field: 'pid', title: $t('browsers.col_pid') },
    { field: 'cpuCores', title: $t('browsers.col_cpu') },
    { field: 'memoryGb', title: $t('browsers.col_ram') },
    { field: 'tags', title: $t('browsers.col_tags') },
    { field: 'extensions', title: $t('browsers.col_extensions') },
    { field: 'isDefault', title: $t('browsers.col_default') },
    { field: 'timezone', title: $t('browsers.col_timezone') },
    { field: 'actions', hideable: false, title: $t('browsers.col_actions') },
  ];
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
): '24h' | '7d' | 'none' | 'older' {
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

export function extractProxyFacets(profile: BrowserProfileRecord): string[] {
  const raw = profile.proxy?.trim();
  if (!raw) return ['direct'];
  const match = /^([a-z0-9]+):\/\//i.exec(raw);
  const scheme = match?.[1]?.toLowerCase();
  return scheme && (PROXY_SCHEMES as readonly string[]).includes(scheme)
    ? ['proxied', scheme]
    : ['proxied'];
}

export function createBrowserFacetExtractors(): Record<
  string,
  (row: BrowserProfileRecord) => string | string[] | undefined
> {
  return {
    activity: (b) => extractBrowserActivityBucket(b),
    cpuCores: (b) => String(b.fingerprintConfig?.hardwareConcurrency ?? 8),
    debuggingPort: (b) =>
      b.debuggingPort ? ['assigned', String(b.debuggingPort)] : ['none'],
    extensions: (b) =>
      b.extensions.length > 0 ? b.extensions : ['__none__'],
    groupName: (b) => b.groupName?.trim() || 'default',
    isDefault: (b) => (b.isDefault ? 'true' : 'false'),
    lastActivityAt: (b) => extractLastActiveBucket(b),
    memoryGb: (b) => String(b.fingerprintConfig?.deviceMemoryGb ?? 16),
    pid: (b) => (b.pid ? ['active', String(b.pid)] : ['none']),
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) => extractProxyFacets(b),
    status: (b) => (b.isRunning ? 'running' : 'stopped'),
    tags: (b) => (b.tags.length > 0 ? b.tags : ['__none__']),
    timezone: (b) => b.timezone?.trim() || 'UTC',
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
): TableFilterField[] {
  const detectedSchemes = new Set<string>();
  const activePorts: string[] = [];
  const activePids: string[] = [];
  const groups: string[] = [];
  const cpuCores: string[] = [];
  const memoryGb: string[] = [];
  const allTags: string[] = [];
  const allExtensions: string[] = [];
  const timezones: string[] = [];
  let hasEmptyTags = false;
  let hasEmptyExtensions = false;

  for (const profile of profiles) {
    for (const part of extractProxyFacets(profile)) {
      if (part !== 'proxied' && part !== 'direct') detectedSchemes.add(part);
    }
    if (profile.debuggingPort) activePorts.push(String(profile.debuggingPort));
    if (profile.pid) activePids.push(String(profile.pid));
    groups.push(profile.groupName?.trim() || 'default');
    cpuCores.push(String(profile.fingerprintConfig?.hardwareConcurrency ?? 8));
    memoryGb.push(String(profile.fingerprintConfig?.deviceMemoryGb ?? 16));
    timezones.push(profile.timezone?.trim() || 'UTC');
    if (profile.tags.length > 0) {
      allTags.push(...profile.tags);
    } else {
      hasEmptyTags = true;
    }
    if (profile.extensions.length > 0) {
      allExtensions.push(...profile.extensions);
    } else {
      hasEmptyExtensions = true;
    }
  }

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
      options: buildUniqueFilterOptions(groups),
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
      columnId: 'timezone',
      icon: Globe,
      options: buildUniqueFilterOptions(timezones),
      title: $t('browsers.col_timezone'),
    },
  ];
}

export function createBrowserRowActionGroups(
  profile: BrowserProfileRecord,
  actions: BrowserRowCallbacks,
  options?: { includeToggleRun?: boolean; mutating?: boolean },
): TableRowActionGroup[] {
  const mutating = Boolean(options?.mutating);
  const primaryItems: TableRowActionGroup['items'] = [];
  if (options?.includeToggleRun) {
    primaryItems.push({
      disabled: mutating,
      icon: profile.isRunning ? Square : Play,
      id: 'toggle-run',
      label: profile.isRunning
        ? $t('browsers.action_stop')
        : $t('browsers.action_run'),
      onSelect: () => actions.onToggleRun(profile),
    });
  }
  primaryItems.push(
    {
      icon: Eye,
      id: 'inspect',
      label: $t('browsers.action_inspect'),
      onSelect: () => actions.onInspect(profile),
    },
    {
      icon: Pencil,
      id: 'edit',
      label: $t('common.edit'),
      onSelect: () => actions.onEdit(profile),
    },
    {
      icon: Cookie,
      id: 'cookies',
      label: $t('browsers.action_cookies'),
      onSelect: () => actions.onCookies(profile),
    },
    {
      icon: ShieldCheck,
      id: 'stealth',
      label: $t('browsers.action_stealth_check'),
      onSelect: () => actions.onInspectStealth(profile),
    },
    {
      hidden: !profile.proxy,
      icon: Wifi,
      id: 'probe-proxy',
      label: $t('browsers.action_probe_proxy'),
      onSelect: () => actions.onProbeProxy(profile),
    },
    {
      disabled: profile.isDefault || mutating,
      icon: Star,
      id: 'set-default',
      label: $t('browsers.action_set_default'),
      onSelect: () => actions.onSetDefault(profile),
    },
    {
      disabled: mutating,
      icon: CopyPlus,
      id: 'duplicate',
      label: $t('browsers.action_duplicate'),
      onSelect: () => actions.onDuplicate(profile),
    },
    {
      disabled: profile.isRunning || mutating,
      icon: Unlink,
      id: 'unbind',
      label: $t('browsers.browser_batch_unbind_btn'),
      onSelect: () => actions.onUnbind(profile),
    },
  );

  return [
    {
      id: 'primary',
      items: primaryItems,
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: mutating,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => actions.onDelete(profile),
        },
      ],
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
      { type: 'checkbox', width: 42 },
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
        sortBy: ({ row }) => (row.isRunning ? 'running' : 'stopped'),
        sortable: true,
        title: $t('browsers.col_status'),
        width: 112,
      },
      {
        field: 'activity',
        minWidth: 220,
        slots: { default: 'activity' },
        sortBy: ({ row }) => row.activeUrl || row.activeTitle || '',
        sortable: true,
        title: $t('browsers.col_activity'),
      },
      {
        field: 'lastActivityAt',
        slots: { default: 'lastActivityAt' },
        sortBy: ({ row }) => row.lastActivityAt || '',
        sortable: true,
        title: $t('browsers.col_last_active'),
        width: 164,
      },
      {
        field: 'proxy',
        minWidth: 160,
        slots: { default: 'proxy' },
        sortBy: ({ row }) => row.proxy?.trim() || '',
        sortable: true,
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'groupName',
        slots: { default: 'groupName' },
        sortBy: ({ row }) => row.groupName?.trim() || 'default',
        sortable: true,
        title: $t('browsers.col_group'),
        width: 120,
      },
      {
        field: 'platform',
        slots: { default: 'platform' },
        sortBy: ({ row }) =>
          (row.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
        sortable: true,
        title: $t('browsers.col_os'),
        width: 116,
      },
      {
        field: 'id',
        slots: { default: 'id' },
        sortable: true,
        title: $t('browsers.col_id'),
        width: 148,
      },
      {
        field: 'debuggingPort',
        slots: { default: 'debuggingPort' },
        sortBy: ({ row }) => row.debuggingPort ?? 0,
        sortable: true,
        title: $t('browsers.col_port'),
        width: 96,
      },
      {
        field: 'pid',
        slots: { default: 'pid' },
        sortBy: ({ row }) => row.pid ?? 0,
        sortable: true,
        title: $t('browsers.col_pid'),
        width: 88,
      },
      {
        field: 'cpuCores',
        slots: { default: 'cpuCores' },
        sortBy: ({ row }) => row.fingerprintConfig?.hardwareConcurrency ?? 8,
        sortable: true,
        title: $t('browsers.col_cpu'),
        width: 76,
      },
      {
        field: 'memoryGb',
        slots: { default: 'memoryGb' },
        sortBy: ({ row }) => row.fingerprintConfig?.deviceMemoryGb ?? 16,
        sortable: true,
        title: $t('browsers.col_ram'),
        width: 84,
      },
      {
        field: 'tags',
        minWidth: 140,
        slots: { default: 'tags' },
        sortBy: ({ row }) => row.tags.join(', '),
        sortable: true,
        title: $t('browsers.col_tags'),
      },
      {
        field: 'extensions',
        slots: { default: 'extensions' },
        sortBy: ({ row }) => row.extensions.length,
        sortable: true,
        title: $t('browsers.col_extensions'),
        width: 96,
      },
      {
        field: 'isDefault',
        slots: { default: 'isDefault' },
        sortBy: ({ row }) => (row.isDefault ? 1 : 0),
        sortable: true,
        title: $t('browsers.col_default'),
        width: 96,
      },
      {
        field: 'timezone',
        slots: { default: 'timezone' },
        sortBy: ({ row }) => row.timezone?.trim() || '',
        sortable: true,
        title: $t('browsers.col_timezone'),
        width: 140,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 140,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'cursor-pointer',
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
  };
}
