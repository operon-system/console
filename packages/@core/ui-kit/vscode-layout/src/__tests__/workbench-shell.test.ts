import type { App } from 'vue';

import type { WorkbenchService } from '../types';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import {
  ELEMENT_ID_LAYOUT_SCROLL,
  ELEMENT_ID_MAIN_CONTENT,
} from '@operon-core/shared/constants';

import { afterEach, describe, expect, it, vi } from 'vitest';

import AuxiliaryBarPart from '../components/auxiliary-bar-part.vue';
import EditorAreaPart from '../components/editor-area-part.vue';
import PanelPart from '../components/panel-part.vue';
import SidebarPart from '../components/sidebar-part.vue';
import StatusBarPart from '../components/statusbar-part.vue';
import TitleBarPart from '../components/titlebar-part.vue';
import WorkbenchShell from '../components/workbench-shell.vue';
import { provideWorkbenchService } from '../context/workbench-context';
import { registerStatusBarItem } from '../registry/status-bar-registry';

let activeApp: App | undefined;

interface MountShellOptions {
  initialAuxiliaryVisible?: boolean;
  initialSidebarMode?: 'expanded' | 'hidden' | 'rail';
  initialSidebarWidth?: number;
  isDesktop?: boolean;
  isMobile?: boolean;
}

function mountWorkbench(options: MountShellOptions = {}) {
  const host = document.createElement('div');
  document.body.append(host);

  const isMobile = ref(options.isMobile ?? false);
  let service!: WorkbenchService;

  const Consumer = defineComponent({
    setup() {
      service = provideWorkbenchService({
        initialAuxiliaryVisible: options.initialAuxiliaryVisible ?? false,
        initialSidebarMode: options.initialSidebarMode ?? 'expanded',
        initialSidebarWidth: options.initialSidebarWidth ?? 240,
        isDesktop: options.isDesktop ?? false,
        isMobile,
      });

      return () =>
        h(WorkbenchShell, null, {
          auxiliary: () =>
            h(AuxiliaryBarPart, null, {
              default: () => h('div', { id: 'test-auxiliary' }, 'aux-body'),
            }),
          editor: () =>
            h(EditorAreaPart, null, {
              default: () => h('div', { id: 'test-editor' }, 'editor-body'),
              tabbar: () => h('div', { id: 'test-tabbar' }, 'tabs'),
            }),
          panel: () =>
            h(PanelPart, null, {
              default: () => h('div', { id: 'test-panel' }, 'panel-body'),
            }),
          sidebar: () =>
            h(SidebarPart, null, {
              default: () => h('nav', { id: 'test-sidebar-menu' }, 'menu'),
              footer: () => h('div', { id: 'test-sidebar-footer' }, 'footer'),
              header: () => h('div', { id: 'test-sidebar-header' }, 'header'),
            }),
          statusbar: () => h(StatusBarPart),
          titlebar: () =>
            h(TitleBarPart, null, {
              center: () => h('div', { id: 'test-center' }, 'command'),
              left: () => h('div', { id: 'test-left' }, 'menubar'),
              'left-brand': () => h('div', { id: 'test-brand' }, 'logo'),
              right: () => h('div', { id: 'test-right' }, 'actions'),
              'window-controls': () =>
                h('div', { id: 'test-win-controls' }, 'controls'),
            }),
        });
    },
  });

  activeApp = createApp(Consumer);
  activeApp.mount(host);
  return { host, isMobile, service };
}

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
  delete document.documentElement.dataset.workbenchResizing;
});

describe('workbench-shell and parts', () => {
  it('preserves DOM ID contracts, CSS variables, and titlebar drag regions', () => {
    mountWorkbench({ initialSidebarWidth: 250, isDesktop: true });

    const shell = document.querySelector<HTMLElement>(
      '[data-layout-region="workbench-shell"]',
    );
    const titlebar = document.querySelector<HTMLElement>(
      '[data-layout-region="workbench-titlebar"]',
    );
    const scrollEl = document.querySelector(`#${ELEMENT_ID_LAYOUT_SCROLL}`);
    const mainEl = document.querySelector(`#${ELEMENT_ID_MAIN_CONTENT}`);

    expect(shell).toBeTruthy();
    expect(shell?.style.getPropertyValue('--workbench-titlebar-height')).toBe(
      '36px',
    );
    expect(shell?.style.getPropertyValue('--workbench-sidebar-width')).toBe(
      '250px',
    );
    expect(shell?.style.getPropertyValue('--workbench-statusbar-height')).toBe(
      '28px',
    );
    expect(titlebar?.dataset.tauriDragRegion).toBe('');
    expect(scrollEl).toBeTruthy();
    expect(scrollEl?.className).toContain('flex-col');
    expect(scrollEl?.className).toContain('min-h-0');
    expect(mainEl).toBeTruthy();
    expect(mainEl?.className).toContain('flex-1');
    expect(mainEl?.className).toContain('min-h-0');
    expect(mainEl?.className).not.toContain('min-h-full');
    expect(mainEl?.querySelector('#test-editor')).toBeTruthy();
  });

  it('renders StatusBarPart items in priority order with tones, badge, and click handler', async () => {
    const onClick = vi.fn();
    const disposers = [
      registerStatusBarItem({
        alignment: 'left',
        badgeCount: 3,
        id: 'tasks',
        onClick,
        priority: 100,
        spinning: true,
        text: 'Tasks',
        tone: 'info',
      }),
      registerStatusBarItem({
        alignment: 'left',
        id: 'gateway',
        priority: 200,
        text: 'Connected',
        tone: 'success',
      }),
      registerStatusBarItem({
        alignment: 'right',
        id: 'version',
        priority: 10,
        text: 'v2.0.0',
      }),
    ];

    try {
      mountWorkbench();
      await nextTick();

      const statusbar = document.querySelector(
        '[data-layout-region="workbench-statusbar"]',
      );
      expect(statusbar).toBeTruthy();

      const renderedIds = [
        ...(statusbar?.querySelectorAll<HTMLElement>('[data-status-item]') ??
          []),
      ].map((el) => el.dataset.statusItem);
      expect(renderedIds).toEqual(['gateway', 'tasks', 'version']);

      const tasksBtn = statusbar?.querySelector('[data-status-item="tasks"]');
      expect(tasksBtn?.textContent).toContain('Tasks');
      expect(tasksBtn?.textContent).toContain('3');
      expect(tasksBtn?.className).toContain('text-primary');

      tasksBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      for (const dispose of disposers) {
        dispose();
      }
    }
  });

  it('tracks GPU ghost sash resize and snaps to hidden below 120px', async () => {
    const { service } = mountWorkbench({ initialSidebarWidth: 240 });

    const handle = document.querySelector(
      '[data-layout-region="workbench-sidebar-resize-handle"]',
    );
    expect(handle).toBeTruthy();

    handle?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, clientX: 240 }),
    );
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 290 }));
    await nextTick();

    const ghostSash = document.querySelector<HTMLElement>(
      '[data-layout-region="workbench-ghost-sash"]',
    );
    expect(ghostSash?.style.transform).toBe('translate3d(50px, 0, 0)');
    expect(service.sidebarWidth.value).toBe(240);
    expect(document.documentElement.dataset.workbenchResizing).toBe('true');

    window.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(service.sidebarWidth.value).toBe(290);
    expect(document.documentElement.dataset.workbenchResizing).toBeUndefined();

    // Drag below 120px snap threshold to hide desktop sidebar
    const nextHandle = document.querySelector(
      '[data-layout-region="workbench-sidebar-resize-handle"]',
    );
    nextHandle?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, clientX: 290 }),
    );
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 90 }));
    window.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(service.sidebarMode.value).toBe('hidden');
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
  });

  it('opens mobile Sheet drawer on toggle and supports Ctrl+B shortcut', async () => {
    const { service } = mountWorkbench({ isMobile: true });

    expect(document.querySelector('[data-mobile="true"]')).toBeNull();

    window.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'b' }),
    );
    await nextTick();
    await nextTick();

    expect(service.mobileDrawerOpen.value).toBe(true);
    expect(service.sidebarMode.value).toBe('expanded');

    const mobileSheet = document.querySelector('[data-mobile="true"]');
    expect(mobileSheet).toBeTruthy();
    expect(mobileSheet?.querySelector('#test-sidebar-menu')).toBeTruthy();
  });

  it('places all three layout toggles on right titlebar controls', async () => {
    const { service } = mountWorkbench();
    await nextTick();

    const titlebar = document.querySelector<HTMLElement>(
      '[data-layout-region="workbench-titlebar"]',
    );
    const leftGroup = titlebar?.firstElementChild;
    const rightGroup = titlebar?.lastElementChild;
    const layoutControls = rightGroup?.querySelector(
      '[data-layout-region="workbench-layout-controls"]',
    );

    expect(
      leftGroup?.querySelector('[data-testid="workbench-sidebar-toggle"]'),
    ).toBeNull();
    expect(leftGroup?.querySelector('#test-brand')).toBeTruthy();
    expect(leftGroup?.querySelector('#test-left')).toBeTruthy();

    const toggleIds = [
      ...(layoutControls?.querySelectorAll<HTMLElement>(
        '[data-testid^="workbench-"]',
      ) ?? []),
    ].map((el) => el.dataset.testid);
    expect(toggleIds).toEqual([
      'workbench-sidebar-toggle',
      'workbench-panel-toggle',
      'workbench-auxiliary-toggle',
    ]);

    expect(
      document.querySelector('[data-testid="workbench-sidebar-rail-toggle"]'),
    ).toBeNull();
    expect(
      document.querySelector('[data-testid="workbench-statusbar-toggle"]'),
    ).toBeNull();

    const auxBtn = document.querySelector(
      '[data-testid="workbench-auxiliary-toggle"]',
    );
    auxBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(service.contextKeys.value.auxiliaryVisible).toBe(true);
    expect(document.querySelector('#test-auxiliary')).toBeTruthy();
  });

  it('positions bottom panel justified full-width below sidebar, editor, and auxiliary row', async () => {
    const { service } = mountWorkbench({ isMobile: false });
    service.openPanel('terminal');
    await nextTick();

    const panel = document.querySelector<HTMLElement>(
      '[data-layout-region="workbench-panel"]',
    );
    expect(panel).toBeTruthy();
    expect(panel?.closest('[data-slot="sidebar-wrapper"]')).toBeNull();

    const bodyWrapper = panel?.parentElement;
    const upperRow = bodyWrapper?.firstElementChild as HTMLElement | null;
    expect(upperRow?.querySelector('[data-slot="sidebar"]')).toBeTruthy();
    expect(upperRow?.querySelector('#test-editor')).toBeTruthy();
    expect(
      upperRow?.querySelector('[data-layout-region="workbench-panel"]'),
    ).toBeNull();

    service.togglePanelMaximize();
    await nextTick();
    expect(upperRow?.style.display).toBe('none');
  });

  it('toggles secondary right sidebar via Ctrl+Alt+B and supports Zen Mode exit guide', async () => {
    const { service } = mountWorkbench({ isMobile: false });
    await nextTick();

    expect(service.contextKeys.value.auxiliaryVisible).toBe(false);
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        altKey: true,
        bubbles: true,
        ctrlKey: true,
        key: 'b',
      }),
    );
    await nextTick();
    expect(service.contextKeys.value.auxiliaryVisible).toBe(true);
    expect(service.sidebarMode.value).toBe('expanded');

    service.toggleZenMode();
    await nextTick();
    expect(
      document.querySelector('[data-testid="workbench-zen-hint"]'),
    ).toBeTruthy();

    // First Esc arms exit without leaving Zen Mode
    window.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
    );
    await nextTick();
    expect(service.contextKeys.value.inZenMode).toBe(true);

    // Second Esc exits Zen Mode cleanly
    window.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
    );
    await nextTick();
    expect(service.contextKeys.value.inZenMode).toBe(false);
    expect(
      document.querySelector('[data-testid="workbench-zen-hint"]'),
    ).toBeNull();

    // Clicking Exit button also exits Zen Mode
    service.toggleZenMode();
    await nextTick();
    const exitBtn = document.querySelector(
      '[data-testid="workbench-zen-exit"]',
    );
    exitBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(service.contextKeys.value.inZenMode).toBe(false);
  });

  it('toggles bottom panel on Terminal tab with Ctrl+` and Ctrl+J', async () => {
    const { service } = mountWorkbench({ isMobile: false });
    await nextTick();

    expect(service.contextKeys.value.panelVisible).toBe(false);
    expect(
      document.querySelector('[data-testid="workbench-panel-toggle"]'),
    ).toBeTruthy();

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        code: 'Backquote',
        ctrlKey: true,
        key: '`',
      }),
    );
    await nextTick();
    expect(service.contextKeys.value.panelVisible).toBe(true);
    expect(service.activePanelTab.value).toBe('terminal');
    expect(document.querySelector('#test-panel')).toBeTruthy();

    // Pressing Ctrl+` even while focus is inside an input closes the terminal panel
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        code: 'Backquote',
        ctrlKey: true,
        key: '`',
      }),
    );
    await nextTick();
    expect(service.contextKeys.value.panelVisible).toBe(false);

    // Ctrl+J toggles panel at active tab
    service.setActivePanelTab('services');
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        code: 'KeyJ',
        ctrlKey: true,
        key: 'j',
      }),
    );
    await nextTick();
    expect(service.contextKeys.value.panelVisible).toBe(true);
    expect(service.activePanelTab.value).toBe('services');

    // Ctrl+` when panel is on a non-terminal tab switches to terminal instead of closing
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        code: 'Backquote',
        ctrlKey: true,
        key: '`',
      }),
    );
    await nextTick();
    expect(service.contextKeys.value.panelVisible).toBe(true);
    expect(service.activePanelTab.value).toBe('terminal');
  });
});
