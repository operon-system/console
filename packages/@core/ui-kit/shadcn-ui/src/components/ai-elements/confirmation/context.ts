import type { InjectionKey, Ref } from 'vue';

import type { AiToolApproval, AiToolState } from '../types';

import { inject } from 'vue';

export interface ConfirmationContextValue {
  approval: Ref<AiToolApproval | undefined>;
  state: Ref<AiToolState>;
}

export const ConfirmationKey: InjectionKey<ConfirmationContextValue> = Symbol(
  'AiElementsConfirmation',
);

export function useConfirmationContext(): ConfirmationContextValue {
  const ctx = inject(ConfirmationKey);
  if (!ctx) {
    throw new Error(
      'Confirmation subcomponents must be used inside <Confirmation>.',
    );
  }
  return ctx;
}
