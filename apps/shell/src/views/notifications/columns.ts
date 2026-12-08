import type {
  CsvColumn,
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';
import type { NotificationItem } from '@operon/layouts';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Check,
  CheckCheck,
  CircleCheckBig,
  CircleDot,
  CircleX,
  ExternalLink,
  Info,
  Trash2,
  TriangleAlert,
} from '@lucide/vue';

import { $t } from '#/locales';

export type NotificationSeverityType = 'error' | 'info' | 'success' | 'warning';

export interface NotificationRowCallbacks {
  onMarkRead: (item: NotificationItem) => void;
  onOpen: (item: NotificationItem) => void;
  onRemove: (item: NotificationItem) => void;
}

export const NOTIFICATION_CSV_COLUMNS: readonly CsvColumn<NotificationItem>[] =
  [
    { format: (_val, row) => (row.isRead ? 'read' : 'unread'), key: 'isRead' },
    { format: (_val, row) => resolveSeverity(row.severity), key: 'severity' },
    { key: 'title' },
    { key: 'message' },
    { format: (_val, row) => row.source || '', key: 'source' },
    { key: 'date' },
  ];

export const NOTIFICATION_SEVERITY_META: Record<
  NotificationSeverityType,
  {
    badgeVariant: 'destructive' | 'info' | 'success' | 'warning';
    icon: typeof Info;
    labelKey: string;
  }
> = {
  error: {
    badgeVariant: 'destructive',
    icon: CircleX,
    labelKey: 'page.notifications.severityError',
  },
  info: {
    badgeVariant: 'info',
    icon: Info,
    labelKey: 'page.notifications.severityInfo',
  },
  success: {
    badgeVariant: 'success',
    icon: CircleCheckBig,
    labelKey: 'page.notifications.severitySuccess',
  },
  warning: {
    badgeVariant: 'warning',
    icon: TriangleAlert,
    labelKey: 'page.notifications.severityWarning',
  },
};

export function resolveSeverity(severity?: string): NotificationSeverityType {
  switch (severity) {
    case 'error':
    case 'success':
    case 'warning': {
      return severity;
    }
    default: {
      return 'info';
    }
  }
}

export function createNotificationToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'status', title: $t('page.notifications.colStatus') },
    { field: 'severity', title: $t('page.notifications.colSeverity') },
    { field: 'title', title: $t('page.notifications.colTitle') },
    { field: 'source', title: $t('page.notifications.colSource') },
    { field: 'date', title: $t('page.notifications.colDate') },
  ];
}

export function createNotificationFilterFields(): TableFilterField[] {
  return [
    {
      columnId: 'status',
      icon: CircleDot,
      options: [
        {
          icon: CircleDot,
          label: $t('page.notifications.statusUnread'),
          value: 'unread',
        },
        {
          icon: Check,
          label: $t('page.notifications.statusRead'),
          value: 'read',
        },
      ],
      title: $t('page.notifications.colStatus'),
    },
    {
      columnId: 'severity',
      icon: Info,
      options: (
        ['info', 'success', 'warning', 'error'] as NotificationSeverityType[]
      ).map((key) => ({
        icon: NOTIFICATION_SEVERITY_META[key].icon,
        label: $t(NOTIFICATION_SEVERITY_META[key].labelKey),
        value: key,
      })),
      title: $t('page.notifications.colSeverity'),
    },
  ];
}

export function createNotificationRowActionGroups(
  item: NotificationItem,
  actions: NotificationRowCallbacks,
): TableRowActionGroup[] {
  const primaryItems = [];
  if (item.link) {
    primaryItems.push({
      icon: ExternalLink,
      id: 'open',
      label: item.actionLabel || $t('page.notifications.openLink'),
      onSelect: () => actions.onOpen(item),
    });
  }
  if (!item.isRead) {
    primaryItems.push({
      icon: CheckCheck,
      id: 'mark-read',
      label: $t('page.notifications.markRead'),
      onSelect: () => actions.onMarkRead(item),
    });
  }

  const groups: TableRowActionGroup[] = [];
  if (primaryItems.length > 0) {
    groups.push({ id: 'primary', items: primaryItems });
  }
  groups.push({
    id: 'danger',
    items: [
      {
        destructive: true,
        icon: Trash2,
        id: 'delete',
        label: $t('page.notifications.delete'),
        onSelect: () => actions.onRemove(item),
      },
    ],
  });
  return groups;
}

export function createNotificationsGridOptions(ctx: {
  data: NotificationItem[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<NotificationItem> {
  return {
    columns: [
      { align: 'center', type: 'checkbox', width: 44 },
      {
        field: 'status',
        slots: { default: 'status' },
        sortable: true,
        title: $t('page.notifications.colStatus'),
        width: 118,
      },
      {
        field: 'severity',
        slots: { default: 'severity' },
        sortable: true,
        title: $t('page.notifications.colSeverity'),
        width: 126,
      },
      {
        field: 'title',
        minWidth: 280,
        slots: { default: 'title' },
        sortable: true,
        title: $t('page.notifications.colTitle'),
      },
      {
        field: 'source',
        minWidth: 130,
        slots: { default: 'source' },
        sortable: true,
        title: $t('page.notifications.colSource'),
        width: 150,
      },
      {
        field: 'date',
        slots: { default: 'date' },
        sortable: true,
        title: $t('page.notifications.colDate'),
        width: 170,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('page.notifications.colActions'),
        width: 132,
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
