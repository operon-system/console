import { describe, expect, it } from 'vitest';

import {
  formatSessionPillText,
  formatSessionTooltip,
  sessionStatusTone,
  shortDomainLabel,
} from '../session-status-helpers';

describe('session-status-helpers', () => {
  it('formats pills and tooltips for multi-domain status codes', () => {
    expect(shortDomainLabel('facebook.com')).toBe('FB');
    expect(shortDomainLabel('tiktok.com')).toBe('TT');

    const cp956 = {
      accountHint: '100084111',
      browserId: 'prf_1',
      checkedAt: '2026-12-16T14:20:00Z',
      checkpointId: '828281030927956',
      detail: 'Checkpoint 956',
      domain: 'facebook.com',
      platformCode: 'FB_CP_956',
      status: 'checkpoint',
      statusCode: 403,
    };

    expect(formatSessionPillText(cp956)).toBe('FB:956');
    expect(formatSessionTooltip(cp956)).toContain('403 FB_CP_956');
    expect(formatSessionTooltip(cp956)).toContain('UID 100084111');
    expect(sessionStatusTone(403).labelKey).toBe(
      'browsers.session_status_checkpoint',
    );

    expect(
      formatSessionPillText({
        ...cp956,
        platformCode: 'FB_LIVE',
        status: 'live',
        statusCode: 200,
      }),
    ).toBe('FB');
  });
});
