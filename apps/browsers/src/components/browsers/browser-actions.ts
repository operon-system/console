import type { ActionDefinition, TableRowActionGroup } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { createActionRegistry } from '@operon/common-ui';

import {
  Camera,
  Compass,
  Cookie,
  Copy,
  CopyPlus,
  Download,
  Eraser,
  FileArchive,
  LayoutGrid,
  LocateFixed,
  Minimize2,
  Pencil,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Terminal,
  Trash2,
  Unlink,
  Wifi,
  Wrench,
} from '@lucide/vue';

import { $t } from '../../locales';

export type BrowserActionSurface = 'bulk' | 'context-menu' | 'row' | 'sheet';

const browserActionDefinitions: ActionDefinition<
  BrowserProfileRecord,
  BrowserActionsExecutor,
  BrowserActionSurface
>[] = [
  {
    group: 'session',
    hidden: ({ targets }) => !targets.some((t) => !t.isRunning),
    icon: Play,
    iconClass: 'text-success',
    id: 'launch',
    label: () => $t('browsers.action_run'),
    onSelect: ({ executor, targets }) => void executor.batchLaunch(targets),
    surfaces: ['bulk'],
  },
  {
    group: 'session',
    hidden: ({ targets }) => !targets.some((t) => t.isRunning),
    icon: Square,
    iconClass: 'text-warning',
    id: 'stop',
    label: () => $t('browsers.action_stop'),
    onSelect: ({ executor, targets }) => void executor.batchStop(targets),
    surfaces: ['bulk'],
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    id: 'toggle-run',
    label: ({ targets }) =>
      targets[0]?.isRunning
        ? $t('browsers.action_stop')
        : $t('browsers.action_run'),
    onSelect: ({ executor, targets }) => {
      if (targets[0]) void executor.toggleRun(targets[0]);
    },
    resolveIcon: ({ targets }) => (targets[0]?.isRunning ? Square : Play),
    scope: 'single',
    surfaces: ['context-menu'],
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    icon: ShieldCheck,
    id: 'live-check',
    label: () => $t('browsers.action_live_check'),
    onSelect: ({ executor, targets }) => executor.requestLiveCheck(targets),
    surfaces: ['bulk', 'context-menu'],
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    hidden: ({ targets }) => !targets[0]?.isRunning,
    icon: LocateFixed,
    id: 'focus-window',
    label: () => $t('browsers.action_focus_window'),
    onSelect: ({ executor, targets }) => {
      if (targets[0]) void executor.focusProfile(targets[0]);
    },
    scope: 'single',
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    hidden: ({ targets }) => !targets.some((t) => t.isRunning),
    icon: Compass,
    id: 'batch-navigate',
    label: () => $t('browsers.action_batch_navigate'),
    onSelect: ({ executor, targets }) => executor.requestBatchNavigate(targets),
    surfaces: ['bulk'],
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    hidden: ({ targets }) => !targets.some((t) => t.isRunning),
    icon: LayoutGrid,
    id: 'tile-selected',
    label: () => $t('browsers.action_tile_selected'),
    onSelect: ({ executor, targets }) => void executor.tileSelected(targets),
    surfaces: ['bulk'],
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'session',
    hidden: ({ targets }) => !targets.some((t) => t.isRunning),
    icon: Minimize2,
    id: 'minimize-windows',
    label: () => $t('browsers.action_minimize_windows'),
    onSelect: ({ executor, targets }) => void executor.minimizeWindows(targets),
    surfaces: ['bulk'],
  },
  {
    group: 'primary',
    hidden: ({ surface }) => surface === 'sheet',
    icon: Pencil,
    id: 'edit',
    label: () => $t('common.edit'),
    onSelect: ({ executor, targets }) => {
      if (targets[0]) executor.requestEdit(targets[0]);
    },
    scope: 'single',
  },
  {
    group: 'primary',
    icon: Cookie,
    id: 'cookies',
    label: () => $t('browsers.action_cookies'),
    onSelect: ({ executor, targets }) => {
      if (targets[0]) executor.requestCookies(targets[0]);
    },
    scope: 'single',
  },
  {
    disabled: ({ mutating, targets }) => targets.length === 0 || mutating,
    group: 'primary',
    icon: SlidersHorizontal,
    id: 'bulk-edit',
    label: () => $t('browsers.action_bulk_edit'),
    onSelect: ({ clearSelection, executor, targets }) =>
      executor.requestBulkEdit(targets, { mode: 'full' }, clearSelection),
    surfaces: ['bulk'],
  },
  {
    disabled: ({ mutating, targets }) => targets.length === 0 || mutating,
    group: 'primary',
    icon: CopyPlus,
    id: 'duplicate',
    label: () => $t('browsers.action_duplicate'),
    onSelect: ({ executor, surface, targets }) =>
      void (surface === 'bulk'
        ? executor.duplicateBatch(targets)
        : targets[0] && executor.duplicate(targets[0])),
  },
  {
    disabled: ({ targets }) => targets.length === 0,
    group: 'tools',
    icon: Copy,
    id: 'copy-specs',
    label: () => $t('browsers.action_copy_specs'),
    onSelect: ({ executor, targets }) => executor.requestCopySpecs(targets),
  },
  {
    children: ({ executor, mutating, surface, targets }) => {
      const singleTarget = targets[0];
      const hasProxy = targets.some((t) =>
        Boolean(t.proxy?.trim() || t.proxyId),
      );
      const anyRunning = targets.some((t) => t.isRunning);
      const anyStopped = targets.some((t) => !t.isRunning);
      return [
        {
          disabled: targets.length === 0 || mutating,
          hidden: !anyRunning,
          icon: Camera,
          id: 'snapshot',
          label: $t('browsers.action_snapshot'),
          onSelect: () => executor.requestSnapshot(targets),
        },
        {
          disabled: targets.length === 0 || mutating,
          hidden: !anyRunning,
          icon: Eraser,
          id: 'clear-storage',
          label: $t('browsers.action_clear_storage'),
          onSelect: () =>
            void (surface === 'bulk'
              ? executor.clearStorageBatch(targets)
              : singleTarget && executor.clearStorage(singleTarget)),
        },
        {
          disabled: targets.length === 0 || mutating,
          icon: ShieldCheck,
          id: 'stealth',
          label: $t('browsers.action_stealth_check'),
          onSelect: () =>
            void (surface === 'bulk'
              ? executor.inspectStealthBatch(targets)
              : singleTarget && executor.inspectStealth(singleTarget)),
        },
        {
          disabled: mutating,
          hidden: !hasProxy,
          icon: Wifi,
          id: 'probe-proxy',
          label: $t('browsers.action_probe_proxy'),
          onSelect: () =>
            void (surface === 'bulk'
              ? executor.probeProxyBatch(targets)
              : singleTarget && executor.probeProxy(singleTarget)),
        },
        {
          disabled: targets.length === 0,
          icon: Terminal,
          id: 'cli-command',
          label: $t('browsers.action_cli_options'),
          onSelect: () => executor.requestCliCommand(targets),
        },
        {
          disabled: mutating,
          hidden: surface === 'bulk' || !singleTarget,
          icon: FileArchive,
          id: 'export-zip',
          label: $t('browsers.action_export_zip'),
          onSelect: () => {
            if (singleTarget) void executor.exportBundle(singleTarget);
          },
        },
        {
          disabled: !anyStopped || mutating,
          icon: Unlink,
          id: 'unbind',
          label: $t('browsers.browser_batch_unbind_btn'),
          onSelect: () =>
            void (surface === 'bulk'
              ? executor.unbindBatch(targets)
              : singleTarget && executor.unbind(singleTarget)),
        },
      ];
    },
    disabled: ({ targets }) => targets.length === 0,
    group: 'tools',
    icon: Wrench,
    id: 'diagnostics',
    label: () => $t('browsers.action_group_diagnostics'),
  },
  {
    group: 'tools',
    icon: Download,
    id: 'export-csv',
    label: 'CSV',
    onSelect: ({ executor, targets }) => executor.exportCsv(targets),
    surfaces: ['bulk'],
  },
  {
    destructive: true,
    disabled: ({ mutating, targets }) => targets.length === 0 || mutating,
    group: 'danger',
    icon: Trash2,
    id: 'delete',
    label: ({ surface }) =>
      surface === 'bulk'
        ? $t('browsers.batch_delete')
        : $t('browsers.action_move_trash'),
    onSelect: ({ clearSelection, executor, targets }) =>
      executor.requestDelete(targets, clearSelection),
  },
];

export const browserActionRegistry = createActionRegistry<
  BrowserProfileRecord,
  BrowserActionsExecutor,
  BrowserActionSurface
>({
  definitions: browserActionDefinitions,
  groups: ['session', 'primary', 'tools', 'danger'],
});

/**
 * Single action catalog builder for Row menu, Right-click Context Menu, and Sheet footer.
 */
export function createBrowserSingleActionGroups(
  profile: BrowserProfileRecord,
  executor: BrowserActionsExecutor,
  options: {
    mutating?: boolean;
    surface: 'context-menu' | 'row' | 'sheet';
  },
): TableRowActionGroup[] {
  return browserActionRegistry.resolveGroups({
    executor,
    mutating: options.mutating,
    surface: options.surface,
    targets: [profile],
  });
}

/**
 * Toolbar Bulk Actions builder mapped 1:1 to context-menu actions over selected rows.
 */
export function createBrowserBulkActionGroups(
  rows: BrowserProfileRecord[],
  executor: BrowserActionsExecutor,
  clearSelection: () => void,
): TableRowActionGroup[] {
  return browserActionRegistry.resolveGroups({
    clearSelection,
    executor,
    surface: 'bulk',
    targets: rows,
  });
}
