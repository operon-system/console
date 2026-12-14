import type { KernelContext } from '@operon/kernel';

export type NotificationSeverity = 'error' | 'info' | 'success' | 'warning';

export function pushBrowserNotification(
  kernel: Pick<KernelContext, 'events' | 'notifications'>,
  severity: NotificationSeverity,
  title: string,
  link = '/browsers',
) {
  const channels: ('in-app' | 'toast')[] =
    severity === 'error' ? ['in-app', 'toast'] : ['in-app'];
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels,
      link,
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}

export interface SettledBatchSummary {
  failed: number;
  succeeded: number;
  total: number;
}

/**
 * Executes a batch mutation via `Promise.allSettled`, computes success counts,
 * and delivers a severity-matched notification so rejected items never vanish silently.
 */
export async function runSettledBatch<TItem, TResult>(options: {
  eligible: TItem[];
  formatMessage: (succeeded: number, total: number) => string;
  isSuccess?: (value: TResult) => boolean;
  notify: (severity: NotificationSeverity, message: string) => void;
  runMany: (item: TItem) => Promise<TResult>;
  runSingle?: (item: TItem) => Promise<void>;
}): Promise<SettledBatchSummary> {
  const { eligible } = options;
  if (eligible.length === 0) {
    return { failed: 0, succeeded: 0, total: 0 };
  }
  if (eligible.length === 1 && eligible[0] && options.runSingle) {
    await options.runSingle(eligible[0]);
    return { failed: 0, succeeded: 1, total: 1 };
  }

  const outcomes = await Promise.allSettled(
    eligible.map((item) => options.runMany(item)),
  );
  const check = options.isSuccess ?? (() => true);
  const succeeded = outcomes.filter(
    (outcome) => outcome.status === 'fulfilled' && check(outcome.value),
  ).length;
  const total = eligible.length;
  const failed = total - succeeded;
  let severity: NotificationSeverity = 'error';
  if (succeeded === total) {
    severity = 'success';
  } else if (succeeded > 0) {
    severity = 'warning';
  }

  options.notify(severity, options.formatMessage(succeeded, total));
  return { failed, succeeded, total };
}
