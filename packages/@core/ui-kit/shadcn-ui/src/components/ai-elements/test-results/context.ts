import type { ComputedRef, InjectionKey } from 'vue';

import { inject, provide } from 'vue';

export interface TestResultsSummaryData {
  duration?: number;
  failed: number;
  passed: number;
  skipped: number;
  total: number;
}

export interface TestResultsContextValue {
  summary: ComputedRef<TestResultsSummaryData>;
}

export const TestResultsKey: InjectionKey<TestResultsContextValue> =
  Symbol('TestResultsContext');

export function provideTestResults(value: TestResultsContextValue) {
  provide(TestResultsKey, value);
}

export function useTestResults() {
  const context = inject(TestResultsKey);
  if (!context) {
    throw new Error(
      'TestResults subcomponents must be used inside TestResults',
    );
  }
  return context;
}
