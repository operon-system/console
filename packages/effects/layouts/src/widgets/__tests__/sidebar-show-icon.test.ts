// @vitest-environment happy-dom
import type { MenuRecordRaw } from '@operon/types';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { preferences, updatePreferences } from '@operon/preferences';

import { beforeEach, describe, expect, it } from 'vitest';

import LayoutMenu from '../../basic/menu/menu.vue';
import SidebarBlock from '../preferences/blocks/layout/sidebar.vue';

const StubRouterLink = defineComponent({
  name: 'RouterLink',
  props: {
    custom: { default: false, type: Boolean },
    to: { default: '', type: [String, Object] },
  },
  setup(props, { slots }) {
    return () =>
      slots.default?.({
        href: typeof props.to === 'string' ? props.to : '/',
      });
  },
});

const sampleMenus: MenuRecordRaw[] = [
  {
    icon: 'lucide:home',
    name: 'Home',
    path: '/home',
  },
  {
    children: [
      {
        icon: 'lucide:users',
        name: 'Users',
        path: '/system/users',
      },
    ],
    icon: 'lucide:settings',
    name: 'System',
    path: '/system',
  },
];

describe('sidebar showIcon setting and menu rendering', () => {
  beforeEach(() => {
    updatePreferences({
      sidebar: {
        collapsed: false,
        collapsedShowTitle: false,
        enable: true,
        showIcon: true,
      },
    });
  });

  it('toggles preferences.sidebar.showIcon from the sidebar settings block', async () => {
    const container = document.createElement('div');
    document.body.append(container);

    const app = createApp(SidebarBlock, {
      currentLayout: 'sidebar-nav',
      disabled: false,
    });
    await app.mount(container);

    const switches = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ];
    const showIconSwitch = switches.find((btn) =>
      btn.parentElement?.textContent?.includes('preferences.sidebar.showIcon'),
    );

    expect(showIconSwitch).toBeDefined();
    expect(preferences.sidebar.showIcon).toBe(true);

    showIconSwitch?.click();
    await nextTick();
    expect(preferences.sidebar.showIcon).toBe(false);

    showIconSwitch?.click();
    await nextTick();
    expect(preferences.sidebar.showIcon).toBe(true);

    app.unmount();
    container.remove();
  });

  it('hides expanded menu icons when showIcon is false but keeps collapsed icon-only items visible', async () => {
    const container = document.createElement('div');
    document.body.append(container);

    const showIcon = ref(true);
    const collapse = ref(false);

    const Host = defineComponent({
      setup() {
        return () =>
          h(LayoutMenu, {
            collapse: collapse.value,
            menus: sampleMenus,
            mode: 'vertical',
            showIcon: showIcon.value,
          });
      },
    });

    const app = createApp(Host);
    app.component('RouterLink', StubRouterLink);
    app.mount(container);
    await nextTick();

    const expandedIconsBefore = container.querySelectorAll(
      '.operon-menu-item__content .operon-menu__icon, .operon-sub-menu-content .operon-menu__icon',
    );
    expect(expandedIconsBefore.length).toBeGreaterThanOrEqual(2);

    showIcon.value = false;
    await nextTick();
    const expandedIconsHidden = container.querySelectorAll(
      '.operon-menu-item__content .operon-menu__icon, .operon-sub-menu-content .operon-menu__icon',
    );
    expect(expandedIconsHidden.length).toBe(0);

    collapse.value = true;
    await nextTick();
    const collapsedTooltipIcons =
      container.querySelectorAll('.operon-menu__icon');
    expect(collapsedTooltipIcons.length).toBeGreaterThan(0);

    app.unmount();
    container.remove();
  });
});
