import type { VxeTablePropTypes } from 'vxe-table';

import type { Ref } from 'vue';

export type VxeHeaderCheckboxState = 'indeterminate' | boolean;

export interface VxeCheckboxHeaderBinding {
  clearSelection: () => Promise<void>;
  headerCheckboxState: Ref<VxeHeaderCheckboxState>;
  invertLoadedSelection: () => Promise<void>;
  loadedCount: Ref<number>;
  selectAllMatching: () => Promise<void>;
  selectedCount: Ref<number>;
  selectingAll: Ref<boolean>;
  selectLoadedRows: () => Promise<void>;
  toggleHeaderCheckbox: (nextChecked: boolean) => Promise<void>;
  totalRows: Ref<number>;
}

const VXE_CHECKBOX_HEADER_SYMBOL = Symbol('operon:vxe-checkbox-header');

type CheckboxConfigWithBinding<TRow extends Record<string, any>> =
  VxeTablePropTypes.CheckboxConfig<TRow> & {
    [VXE_CHECKBOX_HEADER_SYMBOL]?: VxeCheckboxHeaderBinding;
  };

/**
 * Attaches header-checkbox state and full-dataset selection handlers onto `checkboxConfig`
 * via an enumerable Symbol so shallow spreads keep it while vxe-table ignores it.
 */
export function attachVxeCheckboxHeaderBinding<
  TRow extends Record<string, any>,
>(
  checkboxConfig: VxeTablePropTypes.CheckboxConfig<TRow>,
  binding: VxeCheckboxHeaderBinding,
): VxeTablePropTypes.CheckboxConfig<TRow> {
  return {
    ...checkboxConfig,
    [VXE_CHECKBOX_HEADER_SYMBOL]: binding,
  } as CheckboxConfigWithBinding<TRow>;
}

/**
 * Resolves the header-checkbox binding attached to a `checkboxConfig` object.
 */
export function resolveVxeCheckboxHeaderBinding<
  TRow extends Record<string, any> = Record<string, any>,
>(checkboxConfig: unknown): undefined | VxeCheckboxHeaderBinding {
  if (!checkboxConfig || typeof checkboxConfig !== 'object') {
    return undefined;
  }
  return (checkboxConfig as CheckboxConfigWithBinding<TRow>)[
    VXE_CHECKBOX_HEADER_SYMBOL
  ];
}
