// @vitest-environment happy-dom
import type { SelectOption } from '@operon/types';

import { createApp, defineComponent, h, nextTick } from 'vue';

import { preferences, preferencesManager } from '@operon/preferences';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildWidgetConfigMap,
  resolveWidgetZone,
} from '../../basic/widget-zones';
import Widget from '../preferences/blocks/layout/widget.vue';
import SettingsDialog from '../preferences/settings-dialog.vue';

const CANONICAL_WIDGET_POSITIONS = new Set([
  'header-left',
  'header-right',
  'none',
  'sidebar-header',
  'user-dropdown',
]);

interface CapturedItem {
  key: string;
  label: string;
  position: string;
  positionItems?: SelectOption[];
}

interface CapturedDraggableProps {
  items: CapturedItem[];
  onUpdateOrder?: (keys: string[]) => void;
  onUpdatePosition?: (key: string, position: string) => void;
  positionItems: SelectOption[];
}

let captured: CapturedDraggableProps | null = null;

vi.mock('../preferences/blocks/draggable-list.vue', () => ({
  default: defineComponent({
    name: 'DraggableListStub',
    props: {
      items: { required: true, type: Array },
      onUpdateOrder: { default: undefined, type: Function },
      onUpdatePosition: { default: undefined, type: Function },
      positionItems: { required: true, type: Array },
    },
    setup(props) {
      return () => {
        captured = {
          items: props.items as CapturedItem[],
          onUpdateOrder: props.onUpdateOrder as
            | ((keys: string[]) => void)
            | undefined,
          onUpdatePosition: props.onUpdatePosition as
            | ((key: string, position: string) => void)
            | undefined,
          positionItems: props.positionItems as SelectOption[],
        };
        return h('div', { 'data-testid': 'draggable-list-stub' });
      };
    },
  }),
}));

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function toPositionPropName(widgetKey: string): string {
  if (widgetKey === 'preferences') {
    return 'appPreferencesButtonPosition';
  }
  const base = widgetKey.endsWith('Btn') ? widgetKey.slice(0, -3) : widgetKey;
  return `widget${capitalize(base)}ButtonPosition`;
}

function buildDefaultWidgetProps(emitted: Array<{ event: string; val: any }>) {
  const initialPrefs = preferencesManager.getInitialPreferences();
  const attrs: Record<string, any> = {
    widgetOrder: [...initialPrefs.widget.order],
    'onUpdate:widgetOrder': (val: string[]) =>
      emitted.push({ event: 'update:widgetOrder', val }),
  };
  for (const [section, obj] of Object.entries({
    app: initialPrefs.app,
    widget: initialPrefs.widget,
  })) {
    for (const [subKey, subVal] of Object.entries(obj)) {
      const prop = `${section}${capitalize(subKey)}`;
      attrs[prop] = subVal;
      attrs[`onUpdate:${prop}`] = (val: unknown) =>
        emitted.push({ event: `update:${prop}`, val });
    }
  }
  return attrs;
}

describe('widget registry schema contract', () => {
  beforeEach(() => {
    captured = null;
    void preferencesManager.resetPreferences();
  });

  it('matches defaultPreferences.widget.order 1-to-1 with widget-zones registry and unique slots', () => {
    const order = [...preferences.widget.order];
    const zoneMap = buildWidgetConfigMap({
      isMobile: false,
      showPreferencesInHeader: true,
    });

    expect(new Set(order)).toEqual(new Set(Object.keys(zoneMap)));

    const slotNames = Object.values(zoneMap).map((entry) => entry.slotName);
    expect(new Set(slotNames).size).toBe(slotNames.length);

    expect(resolveWidgetZone('header-left')).toBe('left');
    expect(resolveWidgetZone('header-right')).toBe('right');
    expect(resolveWidgetZone('sidebar-header')).toBe('sidebar-header');
    expect(resolveWidgetZone('none')).toBeNull();
  });

  it('renders every registered widget with canonical position options, valid models, and SettingsDialog bindings', async () => {
    const emitted: Array<{ event: string; val: any }> = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () => h(Widget as any, buildDefaultWidgetProps(emitted)),
    });
    app.mount(host);
    await nextTick();

    expect(captured).not.toBeNull();
    if (!captured) return;

    const currentCaptured = captured;
    const expectedKeys = [...preferences.widget.order];
    expect(currentCaptured.items.map((item) => item.key)).toEqual(expectedKeys);

    const settingsDialogProps = new Set(
      Object.keys(SettingsDialog.props ?? {}),
    );

    for (const item of currentCaptured.items) {
      // Must resolve through labelMap & not leak raw widget key (e.g. tenantSelector)
      expect(item.label).not.toBe(item.key);

      // Position options must stay inside canonical set and include active position
      const options = item.positionItems ?? currentCaptured.positionItems;
      expect(options.length).toBeGreaterThan(0);
      for (const opt of options) {
        expect(CANONICAL_WIDGET_POSITIONS.has(String(opt.value))).toBe(true);
      }
      expect(options.some((opt) => opt.value === item.position)).toBe(true);

      // Must wire a matching model on both Widget.vue and SettingsDialog.vue
      const propName = toPositionPropName(item.key);
      expect(settingsDialogProps.has(propName)).toBe(true);

      const targetOpt =
        options.find((opt) => opt.value !== item.position) ?? options[0];
      if (!targetOpt) continue;
      emitted.length = 0;
      currentCaptured.onUpdatePosition?.(item.key, String(targetOpt.value));
      await nextTick();
      expect(emitted).toContainEqual({
        event: `update:${propName}`,
        val: String(targetOpt.value),
      });
    }

    app.unmount();
    host.remove();
  });

  it('filters unknown or legacy keys (like tenantSelector) from draggable items', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const props = buildDefaultWidgetProps([]);
    props.widgetOrder = ['logo', 'tenantSelector', 'unknownWidget'];

    const app = createApp({
      render: () => h(Widget as any, props),
    });
    app.mount(host);
    await nextTick();

    expect(captured?.items.map((item) => item.key)).toEqual(['logo']);

    app.unmount();
    host.remove();
  });
});
