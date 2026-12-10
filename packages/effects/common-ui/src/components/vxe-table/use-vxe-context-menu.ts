import type { VxeTableDefines, VxeTablePropTypes } from 'vxe-table';

import type { Ref } from 'vue';

import type { TableRowActionGroup } from '../table-actions';

import { computed, ref } from 'vue';

export interface UseVxeContextMenuOptions<
  TRow extends Record<string, any> = Record<string, any>,
> {
  /** Initial enabled state. Defaults to true. */
  enabled?: boolean;
  /** Resolves grouped row actions for the right-clicked row. */
  resolveActions: (row: TRow) => TableRowActionGroup[];
  /** Resolves grouped actions when right-clicking a column header cell. */
  resolveHeaderActions?: (
    column: VxeTableDefines.ColumnInfo<TRow>,
  ) => TableRowActionGroup[];
  /** Resolves an optional header label above the menu (e.g. active selection count). */
  resolveHeaderLabel?: (row: TRow) => string | undefined;
  /** Resolves an optional header label when right-clicking a column header cell. */
  resolveHeaderTitle?: (
    column: VxeTableDefines.ColumnInfo<TRow>,
  ) => string | undefined;
}

export interface VxeContextMenuBinding<
  TRow extends Record<string, any> = Record<string, any>,
> {
  enabled: Ref<boolean>;
  resolveActions: (row: TRow) => TableRowActionGroup[];
  resolveHeaderActions?: (
    column: VxeTableDefines.ColumnInfo<TRow>,
  ) => TableRowActionGroup[];
  resolveHeaderLabel?: (row: TRow) => string | undefined;
  resolveHeaderTitle?: (
    column: VxeTableDefines.ColumnInfo<TRow>,
  ) => string | undefined;
}

// Enumerable symbol survives shallow object spreads while remaining invisible to vxe-table keys.
const VXE_CONTEXT_MENU_SYMBOL = Symbol('operon:vxe-context-menu');

type MenuConfigWithBinding<TRow extends Record<string, any>> =
  VxeTablePropTypes.MenuConfig<TRow> & {
    [VXE_CONTEXT_MENU_SYMBOL]?: VxeContextMenuBinding<TRow>;
  };

/**
 * Resolves the Shadcn context-menu binding attached to a `menuConfig` object.
 */
export function resolveVxeContextMenuBinding<
  TRow extends Record<string, any> = Record<string, any>,
>(menuConfig: unknown): undefined | VxeContextMenuBinding<TRow> {
  if (!menuConfig || typeof menuConfig !== 'object') {
    return undefined;
  }
  return (menuConfig as MenuConfigWithBinding<TRow>)[VXE_CONTEXT_MENU_SYMBOL];
}

/**
 * Binds grouped `TableRowActionGroup[]` actions to `OperonVxeGrid`'s Shadcn
 * right-click `<DropdownMenu>` + `<ActionMenuItems>` overlay when enabled,
 * keeping `menuConfig` clean so `vxe-table` never mounts its own DOM menu.
 */
export function useVxeContextMenu<
  TRow extends Record<string, any> = Record<string, any>,
>(options: UseVxeContextMenuOptions<TRow>) {
  const enabled = ref(options.enabled ?? true);

  function setEnabled(next: boolean) {
    enabled.value = next;
  }

  function toggle() {
    enabled.value = !enabled.value;
  }

  const menuConfig = computed<VxeTablePropTypes.MenuConfig<TRow>>(() => ({
    [VXE_CONTEXT_MENU_SYMBOL]: {
      enabled,
      resolveActions: options.resolveActions,
      resolveHeaderActions: options.resolveHeaderActions,
      resolveHeaderLabel: options.resolveHeaderLabel,
      resolveHeaderTitle: options.resolveHeaderTitle,
    },
    enabled: enabled.value,
  }));

  return {
    enabled,
    menuConfig,
    resolveActions: options.resolveActions,
    setEnabled,
    toggle,
  };
}
