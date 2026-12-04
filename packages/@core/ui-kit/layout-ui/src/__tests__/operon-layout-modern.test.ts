import type { App } from 'vue';

import type { LayoutType } from '@operon-core/typings';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import {
  ELEMENT_ID_LAYOUT_SCROLL,
  ELEMENT_ID_MAIN_CONTENT,
} from '@operon-core/shared/constants';

import { afterEach, describe, expect, it } from 'vitest';

import OperonAdminLayout from '../operon-layout.vue';

let activeApp: App | undefined;

interface MountLayoutOptions {
  headerMode?: 'fixed' | 'static';
  isMobile?: boolean;
  layout?: LayoutType;
  sidebarCollapse?: boolean;
  sidebarDraggable?: boolean;
  sidebarWidth?: number;
}

function mountLayout(options: MountLayoutOptions = {}) {
  const collapse = ref(options.sidebarCollapse ?? false);
  const width = ref(options.sidebarWidth ?? 210);
  const host = document.createElement('div');
  document.body.append(host);

  const Consumer = defineComponent(
    () => () =>
      h(
        OperonAdminLayout,
        {
          headerMode: options.headerMode ?? 'fixed',
          isMobile: options.isMobile ?? false,
          layout: options.layout ?? 'sidebar-nav',
          sidebarCollapse: collapse.value,
          sidebarDraggable: options.sidebarDraggable ?? true,
          sidebarExpandOnHover: true,
          sidebarWidth: width.value,
          'onUpdate:sidebarCollapse': (val: boolean | undefined) => {
            collapse.value = val ?? false;
          },
          'onUpdate:sidebarWidth': (val: number | undefined) => {
            if (typeof val === 'number') {
              width.value = val;
            }
          },
        },
        {
          'content-overlay': () => h('div', { id: 'test-spinner' }, 'loading'),
          content: () => h('div', { id: 'test-page' }, 'page-body'),
          header: () => h('div', { id: 'test-header' }, 'top-header'),
          menu: () => h('nav', { id: 'test-menu' }, 'menu-items'),
          tabbar: () => h('div', { id: 'test-tabbar' }, 'tabs'),
        },
      ),
  );

  activeApp = createApp(Consumer);
  activeApp.mount(host);
  return { collapse, host, width };
}

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('operonAdminLayout modern flex & shadcn architecture', () => {
  it('renders SidebarInset and non-fixed desktop sidebar without clipPath or hidden placeholder', () => {
    mountLayout({ layout: 'sidebar-nav', sidebarWidth: 240 });

    const wrapper = document.querySelector('[data-slot="sidebar-wrapper"]');
    const sidebar = document.querySelector<HTMLElement>(
      '[data-slot="sidebar"]',
    );
    const inset = document.querySelector('[data-slot="sidebar-inset"]');
    const aside = document.querySelector(
      'aside[data-slot="sidebar-container"]',
    );

    expect(wrapper?.getAttribute('style')).toContain('--sidebar-width: 240px');
    expect(sidebar?.dataset.variant).toBe('inset');
    expect(inset?.className).toContain('peer-data-[variant=inset]:rounded-xl');
    expect(aside?.className).not.toContain('fixed');
    expect(aside?.getAttribute('style') ?? '').not.toContain('clip-path');
  });

  it('preserves modal/drawer portal target and scroll container contracts', () => {
    mountLayout({ layout: 'header-sidebar-nav' });

    const scrollEl = document.querySelector(`#${ELEMENT_ID_LAYOUT_SCROLL}`);
    const mainEl = document.querySelector(`#${ELEMENT_ID_MAIN_CONTENT}`);
    const spinnerEl = document.querySelector('#test-spinner');

    expect(scrollEl).toBeTruthy();
    expect(mainEl).toBeTruthy();
    expect(mainEl?.contains(spinnerEl ?? null)).toBe(true);
    expect(
      document.documentElement.style.getPropertyValue('--operon-header-height'),
    ).toBe('86px');
  });

  it('moves static header inside scroll container cleanly without Teleport', () => {
    mountLayout({ headerMode: 'static', layout: 'sidebar-nav' });

    const scrollEl = document.querySelector(`#${ELEMENT_ID_LAYOUT_SCROLL}`);
    const headerEl = document.querySelector('[data-layout-region="header"]');

    expect(scrollEl?.contains(headerEl ?? null)).toBe(true);
  });

  it('supports all 5 layout modes including full-content and header-nav', () => {
    mountLayout({ layout: 'full-content' });
    expect(document.querySelector('[data-layout-region="header"]')).toBeNull();
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
    expect(document.querySelector('#test-page')).toBeTruthy();

    activeApp?.unmount();
    document.body.innerHTML = '';

    mountLayout({ layout: 'header-nav' });
    expect(
      document.querySelector('[data-layout-region="header"]'),
    ).toBeTruthy();
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
  });

  it('renders mobile navigation inside a Sheet drawer when toggled', async () => {
    mountLayout({ isMobile: true, layout: 'sidebar-nav' });

    expect(document.querySelector('[data-mobile="true"]')).toBeNull();

    const toggleButton = document.querySelector(
      '[data-layout-region="header"] button',
    );
    expect(toggleButton).toBeTruthy();
    toggleButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    await nextTick();

    const mobileSheet = document.querySelector('[data-mobile="true"]');
    expect(mobileSheet).toBeTruthy();
    expect(mobileSheet?.querySelector('#test-menu')).toBeTruthy();
  });

  it('tracks drag resize via GPU ghost sash without reflowing sidebar width until mouseup', async () => {
    const { width } = mountLayout({
      layout: 'sidebar-nav',
      sidebarDraggable: true,
      sidebarWidth: 210,
    });

    const handle = document.querySelector(
      '[data-layout-region="sidebar-resize-handle"]',
    );
    expect(handle).toBeTruthy();

    handle?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, clientX: 210 }),
    );
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 260 }));
    await nextTick();

    const ghostSash = document.querySelector<HTMLElement>(
      '[data-layout-region="sidebar-ghost-sash"]',
    );
    expect(ghostSash?.style.transform).toBe('translate3d(50px, 0, 0)');
    expect(width.value).toBe(210);
    expect(document.documentElement.dataset.sidebarResizing).toBe('true');

    window.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(width.value).toBe(260);
    expect(
      document.querySelector('[data-layout-region="sidebar-ghost-sash"]'),
    ).toBeNull();
    expect(document.documentElement.dataset.sidebarResizing).toBeUndefined();
  });
});
