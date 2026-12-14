import type {
  CsvColumn,
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { BrowserActivityLog } from '../../api/browsers';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Activity,
  ExternalLink,
  Globe,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  User,
} from '@lucide/vue';

import { $t } from '../../locales';

export type ActivityEventType =
  | 'page_visit'
  | 'session_start'
  | 'session_stop'
  | 'stealth_check';

export interface ActivityRowCallbacks {
  onClearProfile: (log: BrowserActivityLog) => void;
  onDeleteRow: (log: BrowserActivityLog) => void;
  onOpenProfile: (browserId: string) => void;
  onOpenUrl: (url: string) => void;
}

export const ACTIVITY_CSV_COLUMNS: readonly CsvColumn<BrowserActivityLog>[] = [
  { key: 'id' },
  { key: 'createdAt' },
  { key: 'browserId' },
  {
    format: (_val, row) => row.browserName || row.browserId,
    key: 'browserName',
  },
  { key: 'eventType' },
  { format: (_val, row) => row.title || '', key: 'title' },
  { format: (_val, row) => row.url || '', key: 'url' },
  { format: (_val, row) => row.tabCount ?? '', key: 'tabCount' },
  { format: (_val, row) => row.detail || '', key: 'detail' },
];

export const ACTIVITY_EVENT_META: Record<
  ActivityEventType,
  {
    badgeVariant: 'info' | 'outline' | 'secondary' | 'success';
    icon: typeof Activity;
    labelKey: string;
  }
> = {
  page_visit: {
    badgeVariant: 'info',
    icon: Globe,
    labelKey: 'browsers.activity_event_page_visit',
  },
  session_start: {
    badgeVariant: 'success',
    icon: Play,
    labelKey: 'browsers.activity_event_session_start',
  },
  session_stop: {
    badgeVariant: 'secondary',
    icon: Square,
    labelKey: 'browsers.activity_event_session_stop',
  },
  stealth_check: {
    badgeVariant: 'outline',
    icon: ShieldCheck,
    labelKey: 'browsers.activity_event_stealth_check',
  },
};

export function resolveActivityEventMeta(eventType: string) {
  if (eventType in ACTIVITY_EVENT_META) {
    return ACTIVITY_EVENT_META[eventType as ActivityEventType];
  }
  return {
    badgeVariant: 'outline' as const,
    icon: Activity,
    labelKey: '',
  };
}

export function createActivityToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'createdAt', title: $t('browsers.activity_panel_col_time') },
    { field: 'browserName', title: $t('browsers.activity_panel_col_profile') },
    { field: 'eventType', title: $t('browsers.activity_panel_col_event') },
    { field: 'title', title: $t('browsers.activity_panel_col_title') },
    { field: 'url', title: $t('browsers.activity_panel_col_url') },
    { field: 'tabCount', title: $t('browsers.activity_panel_col_tabs') },
    { field: 'detail', title: $t('browsers.activity_panel_col_detail') },
  ];
}

export function createActivityFilterFields(
  rows: BrowserActivityLog[],
): TableFilterField[] {
  const profileMap = new Map<string, string>();
  for (const row of rows) {
    if (!profileMap.has(row.browserId)) {
      profileMap.set(row.browserId, row.browserName || row.browserId);
    }
  }
  const profileOptions = [...profileMap.entries()]
    .map(([id, label]) => ({
      icon: User,
      label,
      value: id,
    }))
    .toSorted((a, b) => a.label.localeCompare(b.label));

  return [
    {
      columnId: 'eventType',
      icon: Activity,
      options: (Object.keys(ACTIVITY_EVENT_META) as ActivityEventType[]).map(
        (key) => ({
          icon: ACTIVITY_EVENT_META[key].icon,
          label: $t(ACTIVITY_EVENT_META[key].labelKey),
          value: key,
        }),
      ),
      title: $t('browsers.activity_panel_col_event'),
    },
    ...(profileOptions.length > 0
      ? [
          {
            columnId: 'browserId',
            icon: User,
            options: profileOptions,
            title: $t('browsers.activity_panel_col_profile'),
          } satisfies TableFilterField,
        ]
      : []),
  ];
}

export function createActivityRowActionGroups(
  log: BrowserActivityLog,
  actions: ActivityRowCallbacks,
): TableRowActionGroup[] {
  const primaryItems = [
    {
      icon: User,
      id: 'open-profile',
      label: $t('browsers.activity_panel_open_profile'),
      onSelect: () => actions.onOpenProfile(log.browserId),
    },
  ];
  if (
    log.url &&
    (log.url.startsWith('http://') || log.url.startsWith('https://'))
  ) {
    const targetUrl = log.url;
    primaryItems.push({
      icon: ExternalLink,
      id: 'open-url',
      label: $t('browsers.activity_panel_open_url'),
      onSelect: () => actions.onOpenUrl(targetUrl),
    });
  }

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
          icon: Trash2,
          id: 'delete-row',
          label: $t('browsers.activity_panel_delete_row'),
          onSelect: () => actions.onDeleteRow(log),
        },
        {
          destructive: true,
          icon: Trash2,
          id: 'clear-profile',
          label: $t('browsers.activity_panel_clear_profile'),
          onSelect: () => actions.onClearProfile(log),
        },
      ],
    },
  ];
}

export function createActivityGridOptions(ctx: {
  data: BrowserActivityLog[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<BrowserActivityLog> {
  return {
    columns: [
      { align: 'center', type: 'checkbox', width: 44 },
      {
        field: 'createdAt',
        slots: { default: 'createdAt' },
        sortable: true,
        title: $t('browsers.activity_panel_col_time'),
        width: 156,
      },
      {
        field: 'browserName',
        minWidth: 160,
        slots: { default: 'browserName' },
        sortable: true,
        title: $t('browsers.activity_panel_col_profile'),
        width: 185,
      },
      {
        field: 'eventType',
        slots: { default: 'eventType' },
        sortable: true,
        title: $t('browsers.activity_panel_col_event'),
        width: 136,
      },
      {
        field: 'title',
        minWidth: 180,
        slots: { default: 'title' },
        sortable: true,
        title: $t('browsers.activity_panel_col_title'),
      },
      {
        field: 'url',
        minWidth: 210,
        slots: { default: 'url' },
        sortable: true,
        title: $t('browsers.activity_panel_col_url'),
      },
      {
        align: 'center',
        field: 'tabCount',
        slots: { default: 'tabCount' },
        sortable: true,
        title: $t('browsers.activity_panel_col_tabs'),
        width: 86,
      },
      {
        field: 'detail',
        minWidth: 160,
        slots: { default: 'detail' },
        title: $t('browsers.activity_panel_col_detail'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 120,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
  };
}
