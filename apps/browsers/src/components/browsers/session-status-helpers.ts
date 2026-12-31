import type { BrowserSessionCheckRecord } from '../../api/browsers';

export function shortDomainLabel(domain: string): string {
  const norm = domain.trim().toLowerCase();
  if (norm === 'facebook.com') return 'FB';
  if (norm === 'tiktok.com') return 'TT';
  if (norm === 'google.com') return 'GG';
  if (norm === 'shopee.vn') return 'SP';
  return norm.split('.')[0]?.slice(0, 4).toUpperCase() || 'WEB';
}

export function sessionStatusTone(statusCode: number): {
  badgeClass: string;
  dotClass: string;
  labelKey: string;
} {
  if (statusCode === 200) {
    return {
      badgeClass: 'border-success/35 bg-success/10 text-success',
      dotClass: 'bg-success',
      labelKey: 'browsers.session_status_live',
    };
  }
  if (statusCode === 403) {
    return {
      badgeClass: 'border-warning/35 bg-warning/10 text-warning',
      dotClass: 'bg-warning',
      labelKey: 'browsers.session_status_checkpoint',
    };
  }
  if (statusCode === 401) {
    return {
      badgeClass: 'border-destructive/35 bg-destructive/10 text-destructive',
      dotClass: 'bg-destructive',
      labelKey: 'browsers.session_status_logged_out',
    };
  }
  if (statusCode === 100) {
    return {
      badgeClass: 'border-primary/30 bg-primary/10 text-primary',
      dotClass: 'bg-primary',
      labelKey: 'browsers.session_status_unverified',
    };
  }
  if (statusCode === 404) {
    return {
      badgeClass: 'border-border bg-muted/60 text-muted-foreground',
      dotClass: 'bg-muted-foreground/60',
      labelKey: 'browsers.session_status_no_session',
    };
  }
  return {
    badgeClass: 'border-destructive/35 bg-destructive/10 text-destructive',
    dotClass: 'bg-destructive',
    labelKey: 'browsers.session_status_error',
  };
}

export function formatSessionPillText(
  check: BrowserSessionCheckRecord,
): string {
  const short = shortDomainLabel(check.domain);
  if (check.statusCode === 403 && check.platformCode.startsWith('FB_CP_')) {
    return `${short}:${check.platformCode.replace('FB_CP_', '')}`;
  }
  if (check.statusCode === 200) return short;
  return `${short}:${check.statusCode}`;
}

export function formatSessionTooltip(check: BrowserSessionCheckRecord): string {
  const parts = [check.domain, `${check.statusCode} ${check.platformCode}`];
  if (check.accountHint) parts.push(`UID ${check.accountHint}`);
  if (check.detail) parts.push(check.detail);
  return parts.join(' · ');
}
