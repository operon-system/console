import type {
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import { $t } from '../../locales';

export * from './filters';
export * from './formatters';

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
        field: 'sessionChecks',
        minWidth: 135,
        slots: { default: 'sessionChecks' },
        title: $t('browsers.col_sessions'),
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
