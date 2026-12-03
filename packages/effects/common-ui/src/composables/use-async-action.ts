import type { Ref } from 'vue';

import { ref } from 'vue';

import { $t } from '@operon/locales';

import { toast } from '@operon-core/shadcn-ui';

export type ActionTelemetryReporter = (
  error: unknown,
  context: Record<string, any>,
) => void;

let telemetryReporter: ActionTelemetryReporter | null = null;

/**
 * Registers the host-level telemetry hook (e.g. Bugsink `captureError`)
 * once at app bootstrap so `@operon/common-ui` stays decoupled from Sentry.
 */
export function setActionTelemetryReporter(
  reporter: ActionTelemetryReporter | null,
): void {
  telemetryReporter = reporter;
}

export interface AsyncActionOptions<T> {
  /** Fallback error message if error has no message */
  errorFallback?: string;
  /** Optional loading message displayed while the promise is pending */
  loading?: string;
  /** If true, re-throws the error to the caller after toast and tracking (defaults to false) */
  rethrow?: boolean;
  /** If false, does not show an error toast (defaults to true) */
  showErrorToast?: boolean;
  /** Success message or a function that receives the resolved data and returns a message */
  success?: ((data: T) => string) | string;
  /** Telemetry context forwarded directly to the registered reporter */
  tracking?: {
    action: string;
    view: string;
    [key: string]: any;
  };
}

export type AsyncActionResult<T> =
  | { data: T; error?: never; ok: true }
  | { data?: never; error: Error; ok: false };

export interface UseAsyncActionResult {
  clearError: () => void;
  error: Ref<Error | null>;
  /** Executes an async task returning explicit `{ ok, data, error }` without throwing (unless `rethrow: true`). */
  execute: <T>(
    task: () => Promise<T>,
    options?: AsyncActionOptions<T>,
  ) => Promise<AsyncActionResult<T>>;
  /** Executes an async task returning `T | undefined` on failure. */
  executeAction: <T>(
    task: () => Promise<T>,
    options?: AsyncActionOptions<T>,
  ) => Promise<T | undefined>;
  /** Reactive loading state */
  isLoading: Ref<boolean>;
  /**
   * @deprecated Use `isLoading` instead.
   */
  loading: Ref<boolean>;
}

function toExplicitErrorInstance(error: unknown, fallback: string): Error {
  if (error instanceof Error) {
    return error.message ? error : new Error(fallback, { cause: error });
  }
  const msg =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : '';
  return new Error(msg || fallback, { cause: error });
}

/**
 * Pure standalone execution helper returning an explicit `{ ok, data, error }` result.
 */
export async function executeResultWithFeedback<T>(
  task: () => Promise<T>,
  options?: AsyncActionOptions<T>,
): Promise<AsyncActionResult<T>> {
  let toastId: number | string | undefined;
  if (options?.loading) {
    toastId = toast.loading(options.loading);
  }

  try {
    const data = await task();

    if (toastId !== undefined) {
      toast.dismiss(toastId);
    }

    if (options?.success) {
      const msg =
        typeof options.success === 'function'
          ? options.success(data)
          : options.success;
      toast.success(msg);
    }

    return { data, ok: true };
  } catch (rawError: unknown) {
    if (toastId !== undefined) {
      toast.dismiss(toastId);
    }

    if (options?.tracking) {
      telemetryReporter?.(rawError, options.tracking);
    }

    const fallback = options?.errorFallback || $t('common.error');
    const explicitError = toExplicitErrorInstance(rawError, fallback);

    if (options?.showErrorToast !== false) {
      toast.error(explicitError.message);
    }

    if (options?.rethrow) {
      throw rawError;
    }

    return { error: explicitError, ok: false };
  }
}

/**
 * Pure standalone execution helper returning `T | undefined`.
 */
export async function executeWithFeedback<T>(
  task: () => Promise<T>,
  options?: AsyncActionOptions<T>,
): Promise<T | undefined> {
  const result = await executeResultWithFeedback(task, options);
  return result.ok ? result.data : undefined;
}

/**
 * Composable providing reactive loading/error state and automated toast/telemetry feedback.
 */
export function useAsyncAction(initialLoading = false): UseAsyncActionResult {
  const isLoading = ref(initialLoading);
  const error = ref<Error | null>(null);

  const clearError = () => {
    error.value = null;
  };

  const execute = async <T>(
    task: () => Promise<T>,
    options?: AsyncActionOptions<T>,
  ): Promise<AsyncActionResult<T>> => {
    isLoading.value = true;
    error.value = null;
    try {
      const result = await executeResultWithFeedback(task, options);
      if (!result.ok) {
        error.value = result.error;
      }
      return result;
    } finally {
      isLoading.value = false;
    }
  };

  const executeAction = async <T>(
    task: () => Promise<T>,
    options?: AsyncActionOptions<T>,
  ): Promise<T | undefined> => {
    const result = await execute(task, options);
    return result.ok ? result.data : undefined;
  };

  return {
    clearError,
    error,
    execute,
    executeAction,
    isLoading,
    loading: isLoading,
  };
}
