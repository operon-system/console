import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  executeResultWithFeedback,
  executeWithFeedback,
  setActionNotificationReporter,
  setActionTelemetryReporter,
  useAsyncAction,
} from '../use-async-action';

const { mockCaptureError, mockToast } = vi.hoisted(() => ({
  mockCaptureError: vi.fn(),
  mockToast: {
    dismiss: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  toast: mockToast,
}));

vi.mock('@operon/locales', () => ({
  $t: (key: string) => key,
}));

describe('useAsyncAction & executeWithFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActionTelemetryReporter(mockCaptureError);
  });

  afterEach(() => {
    setActionTelemetryReporter(null);
    setActionNotificationReporter(null);
  });

  it('manages loading state correctly across resolved lifecycle', async () => {
    const { executeAction, loading } = useAsyncAction();
    expect(loading.value).toBe(false);

    let observedLoadingInside = false;
    const task = vi.fn(async () => {
      observedLoadingInside = loading.value;
      return { id: 123 };
    });

    const result = await executeAction(task, {
      success: 'Task finished successfully',
    });

    expect(observedLoadingInside).toBe(true);
    expect(loading.value).toBe(false);
    expect(result).toEqual({ id: 123 });
    expect(mockToast.success).toHaveBeenCalledWith(
      'Task finished successfully',
    );
    expect(mockCaptureError).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  it('returns explicit ActionResult with reactive error state for inline forms', async () => {
    const { clearError, error, execute, isLoading } = useAsyncAction();
    const boom = new Error('Slug already exists');

    const fail = await execute(
      async () => {
        throw boom;
      },
      { showErrorToast: false },
    );

    expect(isLoading.value).toBe(false);
    expect(fail).toEqual({ error: boom, ok: false });
    expect(error.value).toBe(boom);
    expect(mockToast.error).not.toHaveBeenCalled();

    clearError();
    expect(error.value).toBeNull();

    const success = await execute(async () => 'created');
    expect(success).toEqual({ data: 'created', ok: true });
    expect(error.value).toBeNull();
  });

  it('supports dynamic success message function', async () => {
    const { executeAction } = useAsyncAction();
    await executeAction(async () => ({ name: 'Operon Core' }), {
      success: (data) => `Created ${data.name}`,
    });

    expect(mockToast.success).toHaveBeenCalledWith('Created Operon Core');
  });

  it('handles error, reports to telemetry reporter, and shows error toast', async () => {
    const { executeAction, loading } = useAsyncAction();
    const error = new Error('Network timeout');

    const result = await executeAction(
      async () => {
        throw error;
      },
      {
        errorFallback: 'Failed to execute',
        tracking: { action: 'testAction', view: 'TestView' },
      },
    );

    expect(loading.value).toBe(false);
    expect(result).toBeUndefined();
    expect(mockCaptureError).toHaveBeenCalledWith(error, {
      action: 'testAction',
      view: 'TestView',
    });
    expect(mockToast.error).toHaveBeenCalledWith('Network timeout');
  });

  it('uses errorFallback when error message is missing', async () => {
    const { executeAction } = useAsyncAction();
    await executeAction(
      async () => {
        // oxlint-disable-next-line no-throw-literal -- Exercise non-Error rejection fallback.
        throw {};
      },
      {
        errorFallback: 'Fallback error message',
      },
    );

    expect(mockToast.error).toHaveBeenCalledWith('Fallback error message');
  });

  it('supports rethrow option', async () => {
    const { executeAction } = useAsyncAction();
    const error = new Error('Fatal DB crash');

    await expect(
      executeAction(
        async () => {
          throw error;
        },
        {
          rethrow: true,
        },
      ),
    ).rejects.toThrow('Fatal DB crash');

    expect(mockToast.error).toHaveBeenCalledWith('Fatal DB crash');
  });

  it('works standalone via executeWithFeedback and executeResultWithFeedback', async () => {
    const result = await executeWithFeedback(async () => 'hello world', {
      success: 'Greeting received',
    });
    expect(result).toBe('hello world');

    const explicit = await executeResultWithFeedback(async () => 42);
    expect(explicit).toEqual({ data: 42, ok: true });
  });

  it('routes success silently to bell reporter and errors to bell+toast when notification reporter is registered', async () => {
    const reporter = vi.fn();
    setActionNotificationReporter(reporter);

    const { executeAction } = useAsyncAction();
    await executeAction(async () => ({ id: 'p-1' }), {
      notifyLink: (data) => `/browsers?focus=${data.id}`,
      success: 'Started profile Chromium Open Source',
    });

    expect(reporter).toHaveBeenCalledWith({
      channels: ['in-app'],
      link: '/browsers?focus=p-1',
      severity: 'success',
      title: 'Started profile Chromium Open Source',
    });
    expect(mockToast.success).not.toHaveBeenCalled();

    reporter.mockClear();
    await executeAction(async () => {
      throw new Error('Launch failed');
    });

    expect(reporter).toHaveBeenCalledWith({
      channels: ['in-app', 'toast'],
      severity: 'error',
      title: 'Launch failed',
    });
    expect(mockToast.error).not.toHaveBeenCalled();
  });
});
