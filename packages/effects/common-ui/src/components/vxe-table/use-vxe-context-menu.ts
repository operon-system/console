import type { VxeTableDefines, VxeTablePropTypes } from 'vxe-table';

import type { TableRowActionGroup, TableRowActionItem } from '../table-actions';

import { computed, ref } from 'vue';

export interface UseVxeContextMenuOptions<
  TRow extends Record<string, any> = Record<string, any>,
> {
  /** Initial enabled state. Defaults to false until turned on. */
  enabled?: boolean;
  /** Resolves grouped row actions for the right-clicked row. */
  resolveActions: (row: TRow) => TableRowActionGroup[];
}

/**
 * Injects grouped `TableRowActionGroup[]` actions into vxe-table's right-click
 * context menu (`menuConfig` + `onMenuClick`) when enabled.
 */
export function useVxeContextMenu<
  TRow extends Record<string, any> = Record<string, any>,
>(options: UseVxeContextMenuOptions<TRow>) {
  const enabled = ref(options.enabled ?? false);
  const activeItemsByCode = new Map<string, TableRowActionItem>();

  function setEnabled(next: boolean) {
    enabled.value = next;
  }

  function toggle() {
    enabled.value = !enabled.value;
  }

  const menuConfig = computed<VxeTablePropTypes.MenuConfig<TRow>>(() => {
    if (!enabled.value) {
      return { enabled: false };
    }

    return {
      body: {
        // Non-empty seed required by vxe-table before invoking visibleMethod
        options: [[{ code: '__placeholder__', name: '' }]],
      },
      className: 'operon-vxe-context-menu',
      enabled: true,
      transfer: true,
      visibleMethod: ({ options: menuOptions, row, type }) => {
        if (!enabled.value || type !== 'body' || !row) {
          return false;
        }
        activeItemsByCode.clear();
        const nextGroups: VxeTableDefines.MenuFirstOption[][] = [];
        for (const group of options.resolveActions(row)) {
          const visibleItems = group.items.filter((item) => !item.hidden);
          if (visibleItems.length === 0) {
            continue;
          }
          nextGroups.push(
            visibleItems.map((item) => {
              activeItemsByCode.set(item.id, item);
              return {
                code: item.id,
                disabled: Boolean(item.disabled),
                name: item.label,
                visible: true,
              };
            }),
          );
        }
        if (nextGroups.length === 0) {
          return false;
        }
        menuOptions.splice(0, menuOptions.length, ...nextGroups);
        return true;
      },
    };
  });

  function onMenuClick(params: VxeTableDefines.MenuClickEventParams<TRow>) {
    const code = params.menu?.code;
    if (!code) {
      return;
    }
    const item = activeItemsByCode.get(code);
    if (!item || item.disabled) {
      return;
    }
    item.onSelect();
  }

  return {
    enabled,
    menuConfig,
    onMenuClick,
    setEnabled,
    toggle,
  };
}
