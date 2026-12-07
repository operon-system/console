import type { ComputedRef, InjectionKey, Ref } from 'vue';

import { inject, provide } from 'vue';

export const SIDEBAR_WIDTH = '16rem';
export const SIDEBAR_WIDTH_MOBILE = '18rem';
export const SIDEBAR_WIDTH_ICON = '3rem';

export type SidebarState = 'collapsed' | 'expanded';
export type SidebarVariant = 'floating' | 'inset' | 'sidebar';
export type SidebarCollapsible = 'icon' | 'none' | 'offcanvas';

export interface SidebarContext {
  isMobile: ComputedRef<boolean>;
  open: ComputedRef<boolean>;
  openMobile: Ref<boolean>;
  setOpen: (value: boolean) => void;
  setOpenMobile: (value: boolean) => void;
  /**
   * Mobile drawer width. Exposed through context because the mobile `<Sheet>`
   * teleports to `body`, outside the provider that declares the CSS variable.
   */
  sidebarWidthMobile: ComputedRef<string>;
  state: ComputedRef<SidebarState>;
  toggleSidebar: () => void;
}

const SIDEBAR_CONTEXT_KEY: InjectionKey<SidebarContext> = Symbol(
  'operon-sidebar-context',
);

export function provideSidebarContext(context: SidebarContext) {
  provide(SIDEBAR_CONTEXT_KEY, context);
}

export function useOptionalSidebar(): null | SidebarContext {
  return inject(SIDEBAR_CONTEXT_KEY, null);
}

export function useSidebar(): SidebarContext {
  const context = useOptionalSidebar();
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }
  return context;
}
