// @vitest-environment happy-dom
import type { WidgetPreferences } from '@operon/preferences';
import type { SelectOption } from '@operon/types';

import { createApp, defineComponent, h, nextTick } from 'vue';

import {
  preferences,
  preferencesManager,
  updatePreferences,
} from '@operon/preferences';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveLayoutCapabilities } from '../../basic/layout-capabilities';
import {
  buildWidgetConfigMap,
  resolveWidgetZone,
} from '../../basic/widget-zones';
import Widget from '../preferences/blocks/layout/widget.vue';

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

const WIDGET_KEY_TO_FIELD: Record<string, keyof WidgetPreferences> = {
  breadcrumb: 'breadcrumbButtonPosition',
  gatewayStatus: 'gatewayStatusButtonPosition',
  fullscreen: 'fullscreenButtonPosition',
  globalSearch: 'globalSearchButtonPosition',
  languageToggle: 'languageToggleButtonPosition',
  lockScreenBtn: 'lockScreenButtonPosition',
  logo: 'logoButtonPosition',
  logoutBtn: 'logoutButtonPosition',
  notification: 'notificationButtonPosition',
  refresh: 'refreshButtonPosition',
  sidebarToggle: 'sidebarToggleButtonPosition',
  themeToggle: 'themeToggleButtonPosition',
  timezone: 'timezoneButtonPosition',
  userDropdown: 'userDropdownButtonPosition',
  workspaceSelector: 'workspaceSelectorButtonPosition',
};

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

  it('renders every registered widget with canonical position options and updates preferences directly', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () => h(Widget),
    });
    app.mount(host);
    await nextTick();

    expect(captured).not.toBeNull();
    if (!captured) return;

    const currentCaptured = captured;
    const expectedKeys = [...preferences.widget.order];
    expect(currentCaptured.items.map((item) => item.key)).toEqual(expectedKeys);

    for (const item of currentCaptured.items) {
      expect(item.label).not.toBe(item.key);

      const options = item.positionItems ?? currentCaptured.positionItems;
      expect(options.length).toBeGreaterThan(0);
      for (const opt of options) {
        expect(CANONICAL_WIDGET_POSITIONS.has(String(opt.value))).toBe(true);
      }
      expect(options.some((opt) => opt.value === item.position)).toBe(true);

      const targetOpt =
        options.find((opt) => opt.value !== item.position) ?? options[0];
      if (!targetOpt) continue;
      currentCaptured.onUpdatePosition?.(item.key, String(targetOpt.value));
      await nextTick();

      const field = WIDGET_KEY_TO_FIELD[item.key];
      let actualPosition: unknown;
      if (item.key === 'preferences') {
        actualPosition = preferences.app.preferencesButtonPosition;
      } else if (field) {
        actualPosition = preferences.widget[field];
      }
      expect(actualPosition).toBe(String(targetOpt.value));
    }

    app.unmount();
    host.remove();
  });

  it('filters unknown or legacy keys (like tenantSelector) from draggable items', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    updatePreferences({
      widget: { order: ['logo', 'tenantSelector', 'unknownWidget'] },
    });

    const app = createApp({
      render: () => h(Widget),
    });
    app.mount(host);
    await nextTick();

    expect(captured?.items.map((item) => item.key)).toEqual(['logo']);

    app.unmount();
    host.remove();
  });

  it('hides sidebarToggle declaratively in horizontal header-nav and full-content modes via capabilities', () => {
    const sidebarModes = [
      'sidebar-nav',
      'header-sidebar-nav',
      'mixed-nav',
    ] as const;

    for (const mode of sidebarModes) {
      updatePreferences({
        app: { isMobile: false, layout: mode },
        sidebar: { enable: true },
        widget: {
          sidebarToggle: true,
          sidebarToggleButtonPosition: 'sidebar-header',
        },
      });
      const caps = resolveLayoutCapabilities(preferences);
      const zoneMap = buildWidgetConfigMap({
        capabilities: caps,
        isMobile: false,
        showPreferencesInHeader: true,
      });
      expect(caps.canToggleSidebar).toBe(true);
      expect(zoneMap.sidebarToggle?.zone).toBe('sidebar-header');
    }

    for (const noSidebarMode of ['header-nav', 'full-content'] as const) {
      updatePreferences({
        app: { isMobile: false, layout: noSidebarMode },
        sidebar: { enable: true },
        widget: {
          sidebarToggle: true,
          sidebarToggleButtonPosition: 'sidebar-header',
        },
      });
      const caps = resolveLayoutCapabilities(preferences);
      const zoneMap = buildWidgetConfigMap({
        capabilities: caps,
        isMobile: false,
        showPreferencesInHeader: true,
      });
      expect(caps.canToggleSidebar).toBe(false);
      expect(zoneMap.sidebarToggle?.zone).toBeNull();
    }
  });
});
