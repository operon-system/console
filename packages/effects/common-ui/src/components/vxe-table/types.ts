import type {
  VxeGridInstance,
  VxeGridProps,
  VxeGridPropTypes,
  VxeTableDefines,
} from 'vxe-table';

export type VxeOperonLocale = 'en-US' | 'vi-VN';

export type VxeTableDensity = 'comfortable' | 'compact' | 'normal';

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

export interface SetupOperonVxeOptions {
  dark?: boolean;
  locale?: VxeOperonLocale;
}

export interface OperonVxeGridExpose<
  TData extends Record<string, any> = Record<string, any>,
> {
  getGrid: () => null | VxeGridInstance<TData>;
}

export type {
  VxeGridInstance,
  VxeGridProps,
  VxeGridPropTypes,
  VxeTableDefines,
};
