import { VxeUI } from 'vxe-pc-ui';

const PORTAL_SELECTORS = [
  '[data-reka-popper-content-wrapper]',
  '[data-slot="select-content"]',
  '[data-slot="popover-content"]',
  '[role="listbox"]',
].join(',');

let interceptorsRegistered = false;

function isTargetInsideShadcnPortal(event: Event | undefined): boolean {
  const target = event?.target;
  if (!(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest(PORTAL_SELECTORS));
}

/**
 * Prevents vxe-table from closing active inline editors when users click inside
 * teleported Reka UI / shadcn-vue popovers or select dropdowns.
 */
export function registerShadcnVxeInterceptors(): void {
  if (interceptorsRegistered) {
    return;
  }
  interceptorsRegistered = true;

  VxeUI.interceptor.add('event.clearEdit', {
    tableInterceptorMethod({ $event }) {
      if (isTargetInsideShadcnPortal($event)) {
        return false;
      }
    },
  });

  VxeUI.interceptor.add('event.clearActived', {
    tableInterceptorMethod({ $event }) {
      if (isTargetInsideShadcnPortal($event)) {
        return false;
      }
    },
  });
}
