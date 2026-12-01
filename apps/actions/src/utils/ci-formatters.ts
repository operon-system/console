import type { CiSuiteTarget } from '../api/ci-logs';
import type {
  CiLogRun,
  CiRunStatus,
  CiStepBlock,
  WorkflowRunRecord,
} from './ci-log-parser';

import { computeElapsedSeconds, formatLiveSeconds } from './ci-log-parser';

export const SUITE_TARGETS: { key: string; value: CiSuiteTarget }[] = [
  { key: 'actions.suite_all', value: 'all' },
  { key: 'actions.suite_glossary', value: 'glossary' },
  { key: 'actions.suite_core', value: 'core' },
  { key: 'actions.suite_console', value: 'console' },
  { key: 'actions.suite_docker', value: 'docker' },
];

export function displayRunDuration(run: CiLogRun, nowMs: number): string {
  if (run.totalSeconds !== null) {
    return `${run.totalSeconds.toFixed(1)}s`;
  }
  if (run.status === 'running') {
    const elapsed = computeElapsedSeconds(run.timestamp, nowMs);
    if (elapsed !== null) return formatLiveSeconds(elapsed);
  }
  return '—';
}

export function displayRecordDuration(
  record: Pick<WorkflowRunRecord, 'durationSeconds' | 'startedAt' | 'status'>,
  nowMs: number,
): string {
  if (record.durationSeconds !== null) {
    return `${record.durationSeconds.toFixed(1)}s`;
  }
  if (record.status === 'running') {
    const elapsed = computeElapsedSeconds(record.startedAt, nowMs);
    if (elapsed !== null) return formatLiveSeconds(elapsed);
  }
  return '—';
}

export function displayStepDuration(
  step: CiStepBlock,
  run: CiLogRun,
  nowMs: number,
): string {
  if (step.seconds !== null) {
    return `${step.seconds.toFixed(1)}s`;
  }
  if (step.status === 'running') {
    const elapsed = computeElapsedSeconds(
      step.startedAt ?? run.timestamp,
      nowMs,
    );
    if (elapsed !== null) return formatLiveSeconds(elapsed);
  }
  return step.status === 'stopped' ? '—' : '...';
}

export function formatRunTimestamp(timestamp: null | string): string {
  if (!timestamp) return '';
  const parsed = Date.parse(timestamp);
  if (Number.isNaN(parsed)) return timestamp;
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(parsed);
}

export function statusBadgeVariant(
  status: CiRunStatus | CiStepBlock['status'],
): 'default' | 'destructive' | 'outline' | 'secondary' {
  switch (status) {
    case 'fail': {
      return 'destructive';
    }
    case 'pass': {
      return 'default';
    }
    case 'running': {
      return 'secondary';
    }
    default: {
      return 'outline';
    }
  }
}
