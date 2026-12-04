import type { ComputedRef, MaybeRefOrGetter } from 'vue';

import type {
  Disposer,
  StatusBarAlignment,
  StatusBarItem,
  WorkbenchContextKeys,
} from '../types';

import {
  computed,
  getCurrentScope,
  onScopeDispose,
  shallowReactive,
  toValue,
  watchEffect,
} from 'vue';

const statusBarItemsMap = shallowReactive(new Map<string, StatusBarItem>());

/**
 * Register or update a status bar item by id and return a disposer.
 */
export function registerStatusBarItem(item: StatusBarItem): Disposer {
  statusBarItemsMap.set(item.id, item);

  return () => {
    if (statusBarItemsMap.get(item.id) === item) {
      statusBarItemsMap.delete(item.id);
    }
  };
}

/**
 * Reactively track a status bar item and remove it when the scope stops.
 */
export function useStatusBarItem(
  getter: () => null | StatusBarItem | undefined,
): void {
  let activeId: null | string = null;

  const stopWatch = watchEffect(() => {
    const nextItem = getter();
    if (!nextItem) {
      if (activeId) {
        statusBarItemsMap.delete(activeId);
        activeId = null;
      }
      return;
    }

    if (activeId && activeId !== nextItem.id) {
      statusBarItemsMap.delete(activeId);
    }

    statusBarItemsMap.set(nextItem.id, nextItem);
    activeId = nextItem.id;
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stopWatch();
      if (activeId) {
        statusBarItemsMap.delete(activeId);
        activeId = null;
      }
    });
  }
}

/**
 * Return visible status bar items for one side sorted by priority.
 * Left items sort descending; right items sort ascending so highest priority sits nearest the outer right edge.
 */
export function useStatusBarItems(
  alignment: StatusBarAlignment,
  ctxGetter: MaybeRefOrGetter<WorkbenchContextKeys>,
): ComputedRef<StatusBarItem[]> {
  return computed(() => {
    const ctx = toValue(ctxGetter);
    const filtered: StatusBarItem[] = [];

    for (const item of statusBarItemsMap.values()) {
      if (item.alignment !== alignment) {
        continue;
      }
      if (item.when && !item.when(ctx)) {
        continue;
      }
      filtered.push(item);
    }

    return filtered.toSorted((a, b) =>
      alignment === 'left' ? b.priority - a.priority : a.priority - b.priority,
    );
  });
}
