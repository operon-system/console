import type {
  VxeGridInstance,
  VxeGridProps,
  VxeGridPropTypes,
} from 'vxe-table';

export type VxeOperonLocale = 'en-US' | 'vi-VN';

export type VxeTableDensity = 'comfortable' | 'compact' | 'normal';

export type ShadcnVxeRendererName =
  | 'ShadcnBadge'
  | 'ShadcnButton'
  | 'ShadcnInput'
  | 'ShadcnRowActions'
  | 'ShadcnSelect'
  | 'ShadcnSwitch';

export interface VxeShadcnOption {
  label: string;
  value: string;
}

export interface VxeShadcnColumnOption {
  field: string;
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

export type { VxeGridInstance, VxeGridProps, VxeGridPropTypes };
