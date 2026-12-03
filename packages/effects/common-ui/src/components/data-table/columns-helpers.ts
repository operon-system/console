import type { VNode } from 'vue';

import { h } from 'vue';

/**
 * Filter predicate for multi-select faceted table columns.
 */
export function includesFilterFn(
  row: { getValue: (id: string) => unknown },
  id: string,
  value: string[],
): boolean {
  return value.includes(String(row.getValue(id)));
}

/**
 * Wrap interactive row cells so clicks inside actions/toggles do not trigger row navigation.
 */
export function stopPropagationWrap(className: string, children: VNode[]) {
  return h(
    'div',
    {
      class: className,
      onClick: (e: MouseEvent) => e.stopPropagation(),
    },
    children,
  );
}
