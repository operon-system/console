import { createApp, defineComponent, h, ref } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import {
  createWorkbenchService,
  provideWorkbenchService,
  useWorkbenchService,
} from '../context/workbench-context';

let activeApp: ReturnType<typeof createApp> | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('workbench-context', () => {
  it('computes initial context keys and toggles desktop sidebar modes', () => {
    const service = createWorkbenchService({
      initialSidebarMode: 'expanded',
      initialSidebarWidth: 240,
      isDesktop: true,
    });

    expect(service.contextKeys.value).toEqual({
      auxiliaryVisible: false,
      canToggleAuxiliary: true,
      canTogglePanel: true,
      canToggleSidebar: true,
      commandCenterVisible: true,
      hasAuxiliary: true,
      hasPanel: true,
      hasSidebar: true,
      inZenMode: false,
      isDesktop: true,
      isMobile: false,
      panelMaximized: false,
      panelVisible: false,
      sidebarCollapsed: false,
      sidebarVisible: true,
      statusBarVisible: true,
      titlebarVisible: true,
    });

    service.setSidebarMode('rail');
    expect(service.contextKeys.value.sidebarCollapsed).toBe(true);
    expect(service.contextKeys.value.sidebarVisible).toBe(true);

    service.toggleSidebar();
    expect(service.sidebarMode.value).toBe('hidden');
    expect(service.contextKeys.value.sidebarVisible).toBe(false);

    service.toggleSidebar();
    expect(service.sidebarMode.value).toBe('rail');
    expect(service.contextKeys.value.sidebarVisible).toBe(true);
    expect(service.contextKeys.value.sidebarCollapsed).toBe(true);
  });

  it('toggles mobileDrawerOpen on mobile without mutating desktop sidebarMode', () => {
    const isMobile = ref(true);
    const service = createWorkbenchService({
      initialSidebarMode: 'expanded',
      isMobile,
    });

    expect(service.mobileDrawerOpen.value).toBe(false);
    expect(service.contextKeys.value.sidebarVisible).toBe(false);

    service.toggleSidebar();
    expect(service.mobileDrawerOpen.value).toBe(true);
    expect(service.sidebarMode.value).toBe('expanded');
    expect(service.contextKeys.value.sidebarVisible).toBe(true);
    expect(service.contextKeys.value.sidebarCollapsed).toBe(false);

    service.toggleSidebar();
    expect(service.mobileDrawerOpen.value).toBe(false);
    expect(service.sidebarMode.value).toBe('expanded');
  });

  it('clamps sidebar width and toggles status bar and zen mode', () => {
    const service = createWorkbenchService();

    service.setSidebarWidth(100);
    expect(service.sidebarWidth.value).toBe(180);

    service.setSidebarWidth(500);
    expect(service.sidebarWidth.value).toBe(360);

    service.setSidebarWidth(256.4);
    expect(service.sidebarWidth.value).toBe(256);

    service.toggleStatusBar();
    expect(service.contextKeys.value.statusBarVisible).toBe(false);

    service.toggleStatusBar();
    expect(service.contextKeys.value.statusBarVisible).toBe(true);

    service.setAuxiliaryWidth(120);
    expect(service.auxiliaryWidth.value).toBe(200);
    service.setAuxiliaryWidth(600);
    expect(service.auxiliaryWidth.value).toBe(440);

    service.toggleAuxiliary();
    expect(service.contextKeys.value.auxiliaryVisible).toBe(true);

    service.setPanelHeight(80);
    expect(service.panelHeight.value).toBe(140);
    service.setPanelHeight(900);
    expect(service.panelHeight.value).toBe(640);

    service.openPanel('output');
    expect(service.contextKeys.value.panelVisible).toBe(true);
    expect(service.activePanelTab.value).toBe('output');

    service.togglePanelMaximize();
    expect(service.contextKeys.value.panelMaximized).toBe(true);

    service.toggleZenMode();
    expect(service.contextKeys.value.inZenMode).toBe(true);
    expect(service.contextKeys.value.titlebarVisible).toBe(false);
    expect(service.contextKeys.value.sidebarVisible).toBe(false);
    expect(service.contextKeys.value.auxiliaryVisible).toBe(false);
    expect(service.contextKeys.value.panelVisible).toBe(false);
    expect(service.contextKeys.value.statusBarVisible).toBe(false);
    expect(service.contextKeys.value.commandCenterVisible).toBe(false);

    service.toggleZenMode();
    expect(service.contextKeys.value.inZenMode).toBe(false);
    expect(service.contextKeys.value.titlebarVisible).toBe(true);
    expect(service.contextKeys.value.sidebarVisible).toBe(true);
    expect(service.contextKeys.value.auxiliaryVisible).toBe(true);
    expect(service.contextKeys.value.panelVisible).toBe(true);
    expect(service.contextKeys.value.statusBarVisible).toBe(true);
  });

  it('provides and injects workbench service in component tree and throws outside', () => {
    const host = document.createElement('div');
    document.body.append(host);

    let injectedWidth = 0;

    const Child = defineComponent({
      setup() {
        const svc = useWorkbenchService();
        injectedWidth = svc.sidebarWidth.value;
        return () => h('div');
      },
    });

    const Parent = defineComponent({
      setup() {
        provideWorkbenchService({ initialSidebarWidth: 280 });
        return () => h(Child);
      },
    });

    activeApp = createApp(Parent);
    activeApp.mount(host);
    expect(injectedWidth).toBe(280);

    const Orphan = defineComponent({
      setup() {
        useWorkbenchService();
        return () => h('div');
      },
    });
    const orphanHost = document.createElement('div');
    expect(() => createApp(Orphan).mount(orphanHost)).toThrow(
      'useWorkbenchService must be used inside a WorkbenchShell or provideWorkbenchService scope.',
    );
  });
});
