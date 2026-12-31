import type { InjectionKey } from 'vue';

import type {
  KernelAccountContext,
  KernelApiContext,
  KernelAuthContext,
  KernelContext,
  KernelEventContext,
  KernelNotificationContext,
  KernelWorkspaceContext,
} from './types';

import { inject } from 'vue';

import { createMockKernel } from './mock';

export const KERNEL_INJECTION_KEY: InjectionKey<KernelContext> = Symbol.for(
  'OPERON_KERNEL_CONTEXT',
);

let fallbackKernel: KernelContext | null = null;

function getFallbackKernel(): KernelContext {
  if (!fallbackKernel) {
    fallbackKernel = createMockKernel();
  }
  return fallbackKernel;
}

/** Reset cached fallback kernel (intended for unit tests). */
export function resetFallbackKernel(): void {
  fallbackKernel = null;
}

/**
 * Access the active Operon Kernel Context.
 * In a Host Shell, returns the real injected context.
 * Outside a host shell, falls back gracefully to a singleton mock kernel.
 */
export function useKernel(): KernelContext {
  return inject(KERNEL_INJECTION_KEY, null) ?? getFallbackKernel();
}

export function useKernelAuth(): Readonly<KernelAuthContext> {
  return useKernel().auth;
}

export function useKernelApi(): Readonly<KernelApiContext> {
  return useKernel().api;
}

export function useKernelEvents(): Readonly<KernelEventContext> {
  return useKernel().events;
}

export function useKernelNotifications(): Readonly<KernelNotificationContext> {
  return useKernel().notifications;
}

export function useKernelWorkspace(): Readonly<KernelWorkspaceContext> {
  return useKernel().workspace;
}

export function useKernelAccount(): Readonly<KernelAccountContext> | undefined {
  return useKernel().account;
}

/** True when the micro-app runs standalone on its own domain (not embedded in Workbench). */
export function useIsStandalone(): boolean {
  return useKernel().standalone === true;
}
