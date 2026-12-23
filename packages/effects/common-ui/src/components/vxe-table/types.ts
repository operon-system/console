import type {
  VxeGridInstance,
  VxeGridProps,
  VxeGridPropTypes,
  VxeTableDefines,
} from 'vxe-table';

import type { VxeSelectedCell } from './use-vxe-cell-selection';

export type VxeOperonLocale = 'en-US' | 'vi-VN';

export type VxeTableDensity = 'comfortable' | 'compact' | 'normal';

export type VxeViewMode = 'card' | 'table';

export const VXE_DENSITY_SIZE_MAP = {
  comfortable: 'medium',
  compact: 'mini',
  normal: 'small',
} as const satisfies Record<VxeTableDensity, 'medium' | 'mini' | 'small'>;

export type ShadcnVxeRendererName =
  | 'ShadcnBadge'
  | 'ShadcnInput'
  | 'ShadcnRowActions'
  | 'ShadcnSelect'
  | 'ShadcnSwitch';

export type VxeColumnFixed = 'left' | 'right' | null;

export interface VxeShadcnOption {
  label: string;
  value: string;
}

export interface VxeShadcnColumnOption {
  field: string;
  fixed?: VxeColumnFixed;
  hideable?: boolean;
  title: string;
  visible: boolean;
}

export interface VxeSortOption {
  field: string;
  title: string;
}

export interface SetupOperonVxeOptions {
  dark?: boolean;
  locale?: VxeOperonLocale;
}

export interface OperonVxeGridExpose<
  TData extends Record<string, any> = Record<string, any>,
> {
  clearSelectedCell: () => void;
  getGrid: () => null | VxeGridInstance<TData>;
  getSelectedCell: () => null | VxeSelectedCell;
}

export type {
  VxeGridInstance,
  VxeGridProps,
  VxeGridPropTypes,
  VxeTableDefines,
};
