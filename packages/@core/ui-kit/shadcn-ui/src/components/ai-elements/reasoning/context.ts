import type { ComputedRef, InjectionKey } from 'vue';

import { inject } from 'vue';

export interface ReasoningContextValue {
  duration: ComputedRef<number | undefined>;
  isOpen: ComputedRef<boolean>;
  isStreaming: ComputedRef<boolean>;
  toggle: () => void;
}

export const ReasoningKey: InjectionKey<ReasoningContextValue> = Symbol(
  'AiElementsReasoning',
);

export function useReasoningContext(): ReasoningContextValue {
  const ctx = inject(ReasoningKey);
  if (!ctx) {
    throw new Error('Reasoning subcomponents must be used inside <Reasoning>.');
  }
  return ctx;
}
