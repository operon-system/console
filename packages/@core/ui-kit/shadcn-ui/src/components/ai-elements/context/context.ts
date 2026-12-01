import type { ComputedRef, InjectionKey } from 'vue';

import type { AiTokenUsage } from '../types';

import { inject } from 'vue';

export interface ContextValue {
  maxTokens: ComputedRef<number>;
  modelId: ComputedRef<string | undefined>;
  usage: ComputedRef<AiTokenUsage | undefined>;
  usedTokens: ComputedRef<number>;
}

export const ContextKey: InjectionKey<ContextValue> =
  Symbol('AiElementsContext');

export function useContextValue(): ContextValue {
  const ctx = inject(ContextKey);
  if (!ctx) {
    throw new Error('Context subcomponents must be used inside <Context>.');
  }
  return ctx;
}

export function formatTokenCount(count: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    notation: 'compact',
  }).format(count);
}
