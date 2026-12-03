import type { VxeGlobalRendererHandles } from 'vxe-pc-ui';

import type { TableRowActionGroup } from '../table-actions';
import type { VxeShadcnOption } from './types';

import { h } from 'vue';

import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@operon-core/shadcn-ui';

import { VxeUI } from 'vxe-pc-ui';

import { TableRowActions } from '../table-actions';

let renderersRegistered = false;

function resolveOptions(renderOpts: {
  options?: VxeShadcnOption[];
  props?: Record<string, any>;
}): VxeShadcnOption[] {
  if (Array.isArray(renderOpts.options)) {
    return renderOpts.options;
  }
  if (Array.isArray(renderOpts.props?.options)) {
    return renderOpts.props.options as VxeShadcnOption[];
  }
  return [];
}

function resolveOptionLabel(
  options: VxeShadcnOption[],
  value: unknown,
): string {
  const key = value === undefined || value === null ? '' : String(value);
  return options.find((opt) => opt.value === key)?.label ?? key;
}

function renderShadcnInput(
  value: string,
  onUpdate: (next: string) => void,
  extraProps?: Record<string, any>,
) {
  return h(Input, {
    ...extraProps,
    class: ['h-8 text-xs', extraProps?.class],
    modelValue: value,
    'onUpdate:modelValue': (val: number | string) => {
      onUpdate(String(val ?? ''));
    },
  });
}

function renderShadcnSelect(
  value: string,
  options: VxeShadcnOption[],
  onUpdate: (next: string) => void,
  extraProps?: Record<string, any>,
) {
  return h(
    Select,
    {
      ...extraProps,
      modelValue: value,
      'onUpdate:modelValue': (val: unknown) => {
        if (val !== undefined && val !== null) {
          onUpdate(String(val));
        }
      },
    },
    {
      default: () => [
        h(
          SelectTrigger,
          { class: ['h-8 w-full text-xs', extraProps?.triggerClass] },
          {
            default: () =>
              h(SelectValue, {
                placeholder: extraProps?.placeholder ?? 'Select...',
              }),
          },
        ),
        h(SelectContent, null, {
          default: () =>
            h(SelectGroup, null, {
              default: () =>
                options.map((opt) =>
                  h(
                    SelectItem,
                    { key: opt.value, value: opt.value },
                    { default: () => opt.label },
                  ),
                ),
            }),
        }),
      ],
    },
  );
}

/**
 * Registers shadcn-vue primitives into VxeUI.renderer so VxeGrid schemas can reference
 * ShadcnInput, ShadcnSelect, ShadcnSwitch, ShadcnBadge, and ShadcnButton declaratively.
 */
export function registerShadcnVxeRenderers(): void {
  if (renderersRegistered) {
    return;
  }
  renderersRegistered = true;

  VxeUI.renderer.add('ShadcnInput', {
    tableAutoFocus: 'input',
    renderTableCell(_renderOpts, { row, column }) {
      const val = row?.[column.field];
      return [h('span', { class: 'text-sm' }, val ?? '')];
    },
    renderTableEdit(renderOpts, params) {
      const { column, row } = params;
      const val = row?.[column.field] ?? '';
      return [
        renderShadcnInput(
          String(val),
          (next) => {
            const isNumeric = renderOpts.props?.type === 'number';
            const parsed =
              isNumeric && next.trim() !== '' && Number.isFinite(Number(next))
                ? Number(next)
                : next;
            row[column.field] = parsed;
            renderOpts.events?.change?.(params);
          },
          renderOpts.props,
        ),
      ];
    },
    renderFormItemContent(
      renderOpts: VxeGlobalRendererHandles.RenderFormItemContentOptions,
      { data, field }: VxeGlobalRendererHandles.RenderFormItemContentParams,
    ) {
      return [
        renderShadcnInput(
          String(data?.[field] ?? ''),
          (next) => {
            data[field] = next;
          },
          renderOpts.props,
        ),
      ];
    },
  });

  VxeUI.renderer.add('ShadcnSelect', {
    renderTableCell(renderOpts, { row, column }) {
      const options = resolveOptions(renderOpts);
      return [
        h(
          'span',
          { class: 'text-sm' },
          resolveOptionLabel(options, row?.[column.field]),
        ),
      ];
    },
    renderTableEdit(renderOpts, params) {
      const { column, row } = params;
      const options = resolveOptions(renderOpts);
      const val = String(row?.[column.field] ?? '');
      return [
        renderShadcnSelect(
          val,
          options,
          (next) => {
            const isNumeric = renderOpts.props?.type === 'number';
            const parsed =
              isNumeric && next.trim() !== '' && Number.isFinite(Number(next))
                ? Number(next)
                : next;
            row[column.field] = parsed;
            renderOpts.events?.change?.(params);
          },
          renderOpts.props,
        ),
      ];
    },
    renderFormItemContent(
      renderOpts: VxeGlobalRendererHandles.RenderFormItemContentOptions,
      { data, field }: VxeGlobalRendererHandles.RenderFormItemContentParams,
    ) {
      const options = resolveOptions(renderOpts);
      return [
        renderShadcnSelect(
          String(data?.[field] ?? ''),
          options,
          (next) => {
            data[field] = next;
          },
          renderOpts.props,
        ),
      ];
    },
  });

  VxeUI.renderer.add('ShadcnSwitch', {
    renderTableDefault(renderOpts, params) {
      const { column, row } = params;
      const checked = Boolean(row?.[column.field]);
      return [
        h(Switch, {
          ...renderOpts.props,
          modelValue: checked,
          'onUpdate:modelValue': (val: boolean) => {
            row[column.field] = val;
            renderOpts.events?.change?.(params);
          },
        }),
      ];
    },
  });

  VxeUI.renderer.add('ShadcnBadge', {
    renderTableDefault(renderOpts, { row, column }) {
      const raw = String(row?.[column.field] ?? '');
      const variantMap = (renderOpts.props?.variantMap ?? {}) as Record<
        string,
        'default' | 'destructive' | 'outline' | 'secondary'
      >;
      const labelMap = (renderOpts.props?.labelMap ?? {}) as Record<
        string,
        string
      >;
      const variant =
        variantMap[raw] ?? renderOpts.props?.variant ?? 'secondary';
      return [h(Badge, { variant }, { default: () => labelMap[raw] ?? raw })];
    },
  });

  VxeUI.renderer.add('ShadcnButton', {
    renderTableDefault(renderOpts, params) {
      const { column, row } = params;
      const label =
        renderOpts.props?.label ?? String(row?.[column.field] ?? '');
      return [
        h(
          Button,
          {
            size: 'sm',
            variant: renderOpts.props?.variant ?? 'outline',
            onClick: (event: MouseEvent) => {
              event.stopPropagation();
              renderOpts.events?.click?.(params, event);
            },
          },
          { default: () => label },
        ),
      ];
    },
  });

  VxeUI.renderer.add('ShadcnRowActions', {
    renderTableDefault(renderOpts, params) {
      const resolveGroups = renderOpts.props?.resolveGroups as
        | ((context: typeof params) => TableRowActionGroup[])
        | undefined;
      const groups = resolveGroups ? resolveGroups(params) : [];
      return [
        h(TableRowActions, {
          align: renderOpts.props?.align ?? 'end',
          contentClass: renderOpts.props?.contentClass ?? 'w-44',
          groups,
          justify: renderOpts.props?.justify ?? 'start',
          triggerLabel: renderOpts.props?.triggerLabel ?? 'Actions',
        }),
      ];
    },
  });
}
