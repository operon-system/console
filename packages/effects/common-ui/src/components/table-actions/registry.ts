import type { Component, Ref } from 'vue';

import type { TableRowActionGroup, TableRowActionItem } from './types';

import { readonly, ref } from 'vue';

const ACTION_MENU_ICONS_STORAGE_KEY = 'operon:ui:action-menu-icons';

function readInitialMenuIconsFlag(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(ACTION_MENU_ICONS_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore storage access errors in restricted sandboxes
  }
  return true;
}

const showMenuIconsState = ref<boolean>(readInitialMenuIconsFlag());

function persistMenuIconsFlag(next: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ACTION_MENU_ICONS_STORAGE_KEY,
      next ? 'true' : 'false',
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function setActionMenuIcons(enabled: boolean) {
  showMenuIconsState.value = Boolean(enabled);
  persistMenuIconsFlag(showMenuIconsState.value);
}

/**
 * Shared global menu icon policy (defaults ON). Switching it off hides menu
 * item icons uniformly across bulk toolbars, row menus, sheets, and context menus.
 */
export function useActionMenuIcons(): {
  setMenuIcons: (enabled: boolean) => void;
  showMenuIcons: Readonly<Ref<boolean>>;
  toggleMenuIcons: () => boolean;
} {
  return {
    setMenuIcons: setActionMenuIcons,
    showMenuIcons: readonly(showMenuIconsState),
    toggleMenuIcons: () => {
      const next = !showMenuIconsState.value;
      setActionMenuIcons(next);
      return next;
    },
  };
}

function filterVisibleActionItems(
  items: TableRowActionItem[],
): TableRowActionItem[] {
  return items
    .filter((item) => !item.hidden)
    .map((item) => {
      const next = { ...item };
      if (Array.isArray(item.children)) {
        next.children = filterVisibleActionItems(item.children);
      }
      if (Array.isArray(item.childGroups)) {
        next.childGroups = filterVisibleActionGroups(item.childGroups);
      }
      return next;
    })
    .filter((item) => {
      if (Array.isArray(item.childGroups)) {
        return item.childGroups.length > 0 || Boolean(item.onSelect);
      }
      return (
        !Array.isArray(item.children) ||
        item.children.length > 0 ||
        Boolean(item.onSelect)
      );
    });
}

/**
 * Filters out hidden items (and parent items whose children are all hidden) and empty groups.
 */
export function filterVisibleActionGroups(
  groups: TableRowActionGroup[],
): TableRowActionGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: filterVisibleActionItems(group.items),
    }))
    .filter((group) => group.items.length > 0);
}

export type ActionScope = 'any' | 'single';

export interface ActionResolveContext<
  TTarget = any,
  TExecutor = any,
  TSurface extends string = string,
> {
  clearSelection?: () => void;
  executor: TExecutor;
  mutating: boolean;
  surface: TSurface;
  targets: TTarget[];
}

export interface ActionDefinition<
  TTarget = any,
  TExecutor = any,
  TSurface extends string = string,
> {
  children?: (
    ctx: ActionResolveContext<TTarget, TExecutor, TSurface>,
  ) => TableRowActionItem[];
  destructive?: boolean;
  disabled?:
    | ((ctx: ActionResolveContext<TTarget, TExecutor, TSurface>) => boolean)
    | boolean;
  group: string;
  hidden?:
    | ((ctx: ActionResolveContext<TTarget, TExecutor, TSurface>) => boolean)
    | boolean;
  icon?: Component;
  iconClass?:
    | ((
        ctx: ActionResolveContext<TTarget, TExecutor, TSurface>,
      ) => string | undefined)
    | string;
  id: string;
  label:
    | ((ctx: ActionResolveContext<TTarget, TExecutor, TSurface>) => string)
    | string;
  onSelect?: (ctx: ActionResolveContext<TTarget, TExecutor, TSurface>) => void;
  resolveIcon?: (
    ctx: ActionResolveContext<TTarget, TExecutor, TSurface>,
  ) => Component | undefined;
  scope?: ActionScope;
  surfaces?: readonly TSurface[];
}

export interface ActionRegistryConfig<
  TTarget = any,
  TExecutor = any,
  TSurface extends string = string,
> {
  definitions: ActionDefinition<TTarget, TExecutor, TSurface>[];
  groups: readonly string[];
}

/**
 * Centralized Action Registry guaranteeing consistent metadata, surface scoping,
 * and icon discipline across Toolbar Bulk, Row, Context Menu, and Sheet menus.
 */
export function createActionRegistry<
  TTarget = any,
  TExecutor = any,
  TSurface extends string = string,
>(config: ActionRegistryConfig<TTarget, TExecutor, TSurface>) {
  function resolveGroups(params: {
    clearSelection?: () => void;
    executor: TExecutor;
    mutating?: boolean;
    surface: TSurface;
    targets: TTarget[];
  }): TableRowActionGroup[] {
    const ctx: ActionResolveContext<TTarget, TExecutor, TSurface> = {
      clearSelection: params.clearSelection,
      executor: params.executor,
      mutating: Boolean(params.mutating),
      surface: params.surface,
      targets: params.targets,
    };

    const buckets = new Map<string, TableRowActionItem[]>();
    for (const groupId of config.groups) {
      buckets.set(groupId, []);
    }

    for (const def of config.definitions) {
      if (def.surfaces && !def.surfaces.includes(params.surface)) continue;

      const isSingleRequired = def.scope === 'single';
      const scopeMismatch = isSingleRequired && params.targets.length !== 1;
      const hidden =
        scopeMismatch ||
        (typeof def.hidden === 'function'
          ? def.hidden(ctx)
          : Boolean(def.hidden));
      const disabled =
        typeof def.disabled === 'function'
          ? def.disabled(ctx)
          : Boolean(def.disabled);

      const icon = def.resolveIcon ? def.resolveIcon(ctx) : def.icon;
      const iconClass =
        typeof def.iconClass === 'function'
          ? def.iconClass(ctx)
          : def.iconClass;
      const label =
        typeof def.label === 'function' ? def.label(ctx) : def.label;
      const children = def.children?.(ctx);

      const item: TableRowActionItem = {
        children,
        destructive: def.destructive,
        disabled,
        hidden,
        icon,
        iconClass,
        id: def.id,
        label,
        onSelect: def.onSelect ? () => def.onSelect?.(ctx) : undefined,
      };

      const targetBucket = buckets.get(def.group);
      if (targetBucket) {
        targetBucket.push(item);
      } else {
        buckets.set(def.group, [item]);
      }
    }

    return [...buckets.entries()]
      .filter(([, items]) => items.length > 0)
      .map(([id, items]) => ({ id, items }));
  }

  return {
    resolveGroups,
  };
}
