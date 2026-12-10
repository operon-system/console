import type { ActionDefinition, TableRowActionGroup } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { createActionRegistry } from '@operon/common-ui';

import {
  ArrowRightLeft,
  Cookie,
  Copy,
  CopyPlus,
  Download,
  Folder,
  Languages,
  Pencil,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Star,
  Terminal,
  Trash2,
  Unlink,
  Wifi,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  getStaticLanguageOptions,
  resolveLanguagePreset,
} from './driver-form-adapter';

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
    group: 'primary',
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
    icon: ShieldCheck,
    id: 'stealth',
    label: () => $t('browsers.action_stealth_check'),
    onSelect: ({ executor, surface, targets }) =>
      void (surface === 'bulk'
        ? executor.inspectStealthBatch(targets)
        : targets[0] && executor.inspectStealth(targets[0])),
  },
  {
    disabled: ({ mutating }) => mutating,
    group: 'primary',
    hidden: ({ targets }) =>
      !targets.some((t) => Boolean(t.proxy?.trim() || t.proxyId)),
    icon: Wifi,
    id: 'probe-proxy',
    label: () => $t('browsers.action_probe_proxy'),
    onSelect: ({ executor, surface, targets }) =>
      void (surface === 'bulk'
        ? executor.probeProxyBatch(targets)
        : targets[0] && executor.probeProxy(targets[0])),
  },
  {
    disabled: ({ mutating, targets }) =>
      Boolean(targets[0]?.isDefault) || mutating,
    group: 'primary',
    icon: Star,
    id: 'set-default',
    label: () => $t('browsers.action_set_default'),
    onSelect: ({ executor, targets }) => {
      if (targets[0]) void executor.setDefault(targets[0]);
    },
    scope: 'single',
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
    disabled: ({ mutating, targets }) =>
      !targets.some((t) => !t.isRunning) || mutating,
    group: 'primary',
    icon: Unlink,
    id: 'unbind',
    label: () => $t('browsers.browser_batch_unbind_btn'),
    onSelect: ({ executor, surface, targets }) =>
      void (surface === 'bulk'
        ? executor.unbindBatch(targets)
        : targets[0] && executor.unbind(targets[0])),
  },
  {
    children: ({ executor, mutating, surface, targets }) => {
      const anyStopped = targets.some((t) => !t.isRunning);
      return executor.availableTargetWorkspaces(targets).map((ws) => ({
        disabled: !anyStopped || mutating || executor.moving.value,
        icon: Folder,
        id: `move-workspace:${ws.id}`,
        label: `${ws.name} (${ws.slug})`,
        onSelect: () =>
          void (surface === 'bulk'
            ? executor.moveToWorkspaceBatch(targets, ws.id)
            : targets[0] && executor.moveToWorkspace(targets[0], ws.id)),
      }));
    },
    disabled: ({ executor, mutating, targets }) =>
      !targets.some((t) => !t.isRunning) || mutating || executor.moving.value,
    group: 'primary',
    hidden: ({ executor, targets }) =>
      executor.availableTargetWorkspaces(targets).length === 0,
    icon: ArrowRightLeft,
    id: 'move-workspace',
    label: () => $t('browsers.action_move_workspace'),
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
    children: ({ clearSelection, executor, mutating, targets }) =>
      getStaticLanguageOptions().map((opt) => ({
        disabled: mutating,
        id: `set-language:${opt.value}`,
        label: opt.label,
        onSelect: () => {
          const preset = resolveLanguagePreset(opt.value);
          const primary = opt.value.split('-')[0] || 'en';
          executor.requestBulkEdit(
            targets,
            {
              mode: 'language',
              presetValues: {
                fp__acceptLang:
                  preset?.acceptLang ?? `${opt.value},${primary};q=0.9`,
                fp__lang: opt.value,
              },
              visibleFields: ['fp__lang', 'fp__acceptLang'],
            },
            clearSelection,
          );
        },
      })),
    disabled: ({ mutating, targets }) => targets.length === 0 || mutating,
    group: 'primary',
    icon: Languages,
    id: 'set-language',
    label: () => $t('browsers.action_set_language'),
  },
  {
    disabled: ({ targets }) => targets.length === 0,
    group: 'export',
    icon: Copy,
    id: 'copy-cli',
    label: () => $t('browsers.action_copy_cli'),
    onSelect: ({ executor, targets }) => executor.copyCliCommand(targets),
  },
  {
    disabled: ({ targets }) => targets.length === 0,
    group: 'export',
    icon: Terminal,
    id: 'cli-command',
    label: () => $t('browsers.action_cli_options'),
    onSelect: ({ executor, targets }) => executor.requestCliCommand(targets),
  },
  {
    group: 'export',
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
  groups: ['session', 'primary', 'export', 'danger'],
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
