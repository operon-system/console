import type { CsvColumn } from '@operon/common-ui';

import type { BrowserProfileRecord, StealthAuditResult } from '../api/browsers';

import { $t } from '../locales';

export const BROWSER_CSV_COLUMNS: readonly CsvColumn<BrowserProfileRecord>[] = [
  { key: 'id' },
  { key: 'name' },
  { key: 'userAgent' },
  { key: 'timezone' },
  { key: 'proxy' },
  { header: 'group', key: 'groupName' },
  {
    format: (tags) => (Array.isArray(tags) ? tags.join('|') : ''),
    key: 'tags',
  },
  { key: 'workspaceId' },
];

const DRIVER_ERROR_RULES: readonly {
  code: string;
  key: string;
  patterns: readonly string[];
}[] = [
  {
    code: 'DRIVER_DISK_FULL',
    key: 'browsers.driver_err_disk',
    patterns: ['DRIVER_DISK_FULL'],
  },
  {
    code: 'DRIVER_CHECKSUM_MISMATCH',
    key: 'browsers.driver_err_checksum',
    patterns: ['DRIVER_CHECKSUM_MISMATCH'],
  },
  {
    code: 'DRIVER_TIMEOUT',
    key: 'browsers.driver_err_timeout',
    patterns: ['DRIVER_TIMEOUT'],
  },
  {
    code: 'DRIVER_DOWNLOAD_CANCELED',
    key: 'browsers.driver_canceled_msg',
    patterns: ['DRIVER_DOWNLOAD_CANCELED'],
  },
  {
    code: 'DRIVER_VERSION_NOT_FOUND',
    key: 'browsers.driver_err_version_not_found',
    patterns: ['DRIVER_VERSION_NOT_FOUND'],
  },
  {
    code: 'DRIVER_NETWORK_ERROR',
    key: 'browsers.driver_err_network',
    patterns: ['DRIVER_NETWORK_ERROR'],
  },
  {
    code: 'PROXY_FAIL_CLOSED',
    key: 'browsers.proxy_fail_closed_msg',
    patterns: ['PROXY_FAIL_CLOSED'],
  },
];

export function parseDriverFailureMessage(raw: string): {
  code: string;
  message: string;
} {
  for (const rule of DRIVER_ERROR_RULES) {
    if (rule.patterns.some((pattern) => raw.includes(pattern))) {
      return {
        code: rule.code,
        message: $t(rule.key),
      };
    }
  }
  return { code: '', message: raw };
}

export function readScreenWorkArea() {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const screenExt = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  return {
    offsetX: Math.round(screenExt.availLeft ?? 0),
    offsetY: Math.round(screenExt.availTop ?? 0),
    screenHeight: Math.round(
      window.screen.availHeight || window.innerHeight || 1080,
    ),
    screenWidth: Math.round(
      window.screen.availWidth || window.innerWidth || 1920,
    ),
  };
}

export function assertValidStealthReport(report: StealthAuditResult): void {
  if (typeof report?.score !== 'number' || !Array.isArray(report?.checks)) {
    throw new TypeError($t('browsers.stealth_audit_stale_gateway'));
  }
}

export function decodeBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.codePointAt(i) ?? 0;
  }
  return bytes;
}

export function formatBatchLaunchNotification(params: {
  errors: readonly string[];
  skipReasons: readonly string[];
  started: number;
  total: number;
}): {
  message: string;
  severity: 'error' | 'success' | 'warning';
} {
  if (params.total === 0) {
    return {
      message: $t('browsers.browser_batch_all_running'),
      severity: 'warning',
    };
  }
  const failed = Math.max(0, params.total - params.started);
  const firstRawReason = params.skipReasons[0] || params.errors[0] || '';
  const parsedReason = firstRawReason
    ? parseDriverFailureMessage(firstRawReason)
    : { code: '', message: '' };
  const reasonText =
    parsedReason.message || firstRawReason || $t('browsers.host_limit_reached');
  const message =
    failed > 0
      ? $t('browsers.batch_launch_partial', {
          reason: reasonText,
          skipped: failed,
          started: params.started,
          total: params.total,
        })
      : $t('browsers.browser_batch_started', {
          count: params.started,
          total: params.total,
        });
  if (params.started > 0 && failed === 0) {
    return { message, severity: 'success' };
  }
  return {
    message,
    severity: params.started > 0 ? 'warning' : 'error',
  };
}
