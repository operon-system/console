import type { InjectionKey } from 'vue';

import type {
  PanelTabId,
  SidebarMode,
  WorkbenchContextKeys,
  WorkbenchService,
  WorkbenchServiceOptions,
} from '../types';

import { computed, inject, provide, ref, toValue } from 'vue';

const WORKBENCH_SERVICE_KEY: InjectionKey<WorkbenchService> = Symbol(
  'operon-workbench-service',
);

const DEFAULT_SIDEBAR_WIDTH = 240;
const MIN_SIDEBAR_WIDTH = 180;
const MAX_SIDEBAR_WIDTH = 360;

const DEFAULT_AUXILIARY_WIDTH = 280;
const MIN_AUXILIARY_WIDTH = 200;
const MAX_AUXILIARY_WIDTH = 440;

const DEFAULT_PANEL_HEIGHT = 260;
const MIN_PANEL_HEIGHT = 140;
const MAX_PANEL_HEIGHT = 640;

function clampBetween(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)));
}

/**
 * Create a reactive workbench service instance for layout state and context keys.
 */
export function createWorkbenchService(
  options: WorkbenchServiceOptions = {},
): WorkbenchService {
  const sidebarMode = ref<SidebarMode>(
    options.initialSidebarMode ?? 'expanded',
  );
  const lastVisibleMode = ref<'expanded' | 'rail'>(
    sidebarMode.value === 'rail' ? 'rail' : 'expanded',
  );
  const sidebarWidth = ref<number>(
    clampBetween(
      options.initialSidebarWidth ?? DEFAULT_SIDEBAR_WIDTH,
      MIN_SIDEBAR_WIDTH,
      MAX_SIDEBAR_WIDTH,
    ),
  );
  const mobileDrawerOpen = ref<boolean>(false);

  const auxiliaryOpen = ref<boolean>(options.initialAuxiliaryVisible ?? false);
  const auxiliaryWidth = ref<number>(
    clampBetween(
      options.initialAuxiliaryWidth ?? DEFAULT_AUXILIARY_WIDTH,
      MIN_AUXILIARY_WIDTH,
      MAX_AUXILIARY_WIDTH,
    ),
  );
  const mobileAuxiliaryOpen = ref<boolean>(false);

  const panelOpen = ref<boolean>(options.initialPanelVisible ?? false);
  const panelHeight = ref<number>(
    clampBetween(
      options.initialPanelHeight ?? DEFAULT_PANEL_HEIGHT,
      MIN_PANEL_HEIGHT,
      MAX_PANEL_HEIGHT,
    ),
  );
  const panelMaximized = ref<boolean>(false);
  const activePanelTab = ref<PanelTabId>(
    options.initialActivePanelTab ?? 'terminal',
  );
  const mobilePanelOpen = ref<boolean>(false);

  const statusBarVisible = ref<boolean>(
    options.initialStatusBarVisible ?? true,
  );
  const inZenMode = ref<boolean>(false);

  const isDesktop = computed(() => toValue(options.isDesktop) ?? false);
  const isMobile = computed(() => toValue(options.isMobile) ?? false);
  const hasSidebar = computed(() => toValue(options.hasSidebar) ?? true);
  const hasAuxiliary = computed(() => toValue(options.hasAuxiliary) ?? true);
  const hasPanel = computed(() => toValue(options.hasPanel) ?? true);
  const commandCenterVisible = computed(
    () => toValue(options.commandCenterVisible) ?? true,
  );
  const baseTitlebarVisible = computed(
    () => toValue(options.titlebarVisible) ?? true,
  );

  const contextKeys = computed<WorkbenchContextKeys>(() => {
    const mobile = isMobile.value;
    const sidebarEnabled = hasSidebar.value;
    const auxiliaryEnabled = hasAuxiliary.value;
    const panelEnabled = hasPanel.value;
    const zen = inZenMode.value;

    const sidebarVisible = mobile
      ? sidebarEnabled && mobileDrawerOpen.value
      : sidebarEnabled && !zen && sidebarMode.value !== 'hidden';

    const sidebarCollapsed =
      !mobile && sidebarMode.value === 'rail' && sidebarVisible;

    const auxiliaryVisible = mobile
      ? auxiliaryEnabled && mobileAuxiliaryOpen.value
      : auxiliaryEnabled && !zen && auxiliaryOpen.value;

    const panelVisible = mobile
      ? panelEnabled && mobilePanelOpen.value
      : panelEnabled && !zen && panelOpen.value;

    return {
      auxiliaryVisible,
      canToggleAuxiliary: auxiliaryEnabled,
      canTogglePanel: panelEnabled,
      canToggleSidebar: sidebarEnabled,
      commandCenterVisible: commandCenterVisible.value && !zen,
      hasAuxiliary: auxiliaryEnabled,
      hasPanel: panelEnabled,
      hasSidebar: sidebarEnabled,
      inZenMode: zen,
      isDesktop: isDesktop.value,
      isMobile: mobile,
      panelMaximized: panelVisible && !mobile && panelMaximized.value,
      panelVisible,
      sidebarCollapsed,
      sidebarVisible,
      statusBarVisible: statusBarVisible.value && !zen,
      titlebarVisible: baseTitlebarVisible.value && !zen,
    };
  });

  function setSidebarMode(mode: SidebarMode) {
    if (mode !== 'hidden') {
      lastVisibleMode.value = mode;
    }
    sidebarMode.value = mode;
  }

  function toggleSidebar() {
    if (!hasSidebar.value) {
      return;
    }
    if (isMobile.value) {
      mobileDrawerOpen.value = !mobileDrawerOpen.value;
      return;
    }
    if (sidebarMode.value === 'hidden') {
      sidebarMode.value = lastVisibleMode.value;
    } else {
      lastVisibleMode.value = sidebarMode.value;
      sidebarMode.value = 'hidden';
    }
  }

  function setSidebarWidth(width: number) {
    sidebarWidth.value = clampBetween(
      width,
      MIN_SIDEBAR_WIDTH,
      MAX_SIDEBAR_WIDTH,
    );
  }

  function toggleAuxiliary() {
    if (!hasAuxiliary.value) {
      return;
    }
    if (isMobile.value) {
      mobileAuxiliaryOpen.value = !mobileAuxiliaryOpen.value;
      return;
    }
    auxiliaryOpen.value = !auxiliaryOpen.value;
  }

  function setAuxiliaryWidth(width: number) {
    auxiliaryWidth.value = clampBetween(
      width,
      MIN_AUXILIARY_WIDTH,
      MAX_AUXILIARY_WIDTH,
    );
  }

  function togglePanel() {
    if (!hasPanel.value) {
      return;
    }
    if (isMobile.value) {
      mobilePanelOpen.value = !mobilePanelOpen.value;
      return;
    }
    panelOpen.value = !panelOpen.value;
  }

  function openPanel(tabId?: PanelTabId) {
    if (!hasPanel.value) {
      return;
    }
    if (tabId) {
      activePanelTab.value = tabId;
    }
    if (isMobile.value) {
      mobilePanelOpen.value = true;
      return;
    }
    panelOpen.value = true;
  }

  function setActivePanelTab(tabId: PanelTabId) {
    activePanelTab.value = tabId;
  }

  function setPanelHeight(height: number) {
    panelHeight.value = clampBetween(
      height,
      MIN_PANEL_HEIGHT,
      MAX_PANEL_HEIGHT,
    );
  }

  function togglePanelMaximize() {
    if (!hasPanel.value) {
      return;
    }
    if (!panelOpen.value && !isMobile.value) {
      panelOpen.value = true;
    }
    panelMaximized.value = !panelMaximized.value;
  }

  function toggleStatusBar() {
    statusBarVisible.value = !statusBarVisible.value;
  }

  function toggleZenMode() {
    inZenMode.value = !inZenMode.value;
  }

  return {
    activePanelTab,
    auxiliaryOpen,
    auxiliaryWidth,
    contextKeys,
    inZenMode,
    mobileAuxiliaryOpen,
    mobileDrawerOpen,
    mobilePanelOpen,
    openPanel,
    panelHeight,
    panelMaximized,
    panelOpen,
    setActivePanelTab,
    setAuxiliaryWidth,
    setPanelHeight,
    setSidebarMode,
    setSidebarWidth,
    sidebarMode,
    sidebarWidth,
    statusBarVisible,
    toggleAuxiliary,
    togglePanel,
    togglePanelMaximize,
    toggleSidebar,
    toggleStatusBar,
    toggleZenMode,
  };
}

/**
 * Provide workbench state and actions to descendant layout components.
 */
export function provideWorkbenchService(
  options: WorkbenchServiceOptions = {},
): WorkbenchService {
  const service = createWorkbenchService(options);
  provide(WORKBENCH_SERVICE_KEY, service);
  return service;
}

/**
 * Inject an existing workbench service if a parent provided one.
 */
export function useOptionalWorkbenchService(): null | WorkbenchService {
  return inject(WORKBENCH_SERVICE_KEY, null);
}

/**
 * Inject the active workbench service. Throws when called outside a provider.
 */
export function useWorkbenchService(): WorkbenchService {
  const service = useOptionalWorkbenchService();
  if (!service) {
    throw new Error(
      'useWorkbenchService must be used inside a WorkbenchShell or provideWorkbenchService scope.',
    );
  }
  return service;
}
