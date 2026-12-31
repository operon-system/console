import { normalizeGatewayBaseUrl } from '@operon/kernel';

import { renderSVG } from 'uqr';

export const DEFAULT_REMOTE_WEB_URL = 'https://browser.tuquet.com';
const PAIR_URL_STORAGE_KEY = 'operon:access-tokens:pair-url-v1';

export interface EnrollmentLinkInput {
  gatewayUrl: string;
  name: string;
  token: string;
  webUrl?: string;
}

export function readRememberedPairUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const clean = window.localStorage.getItem(PAIR_URL_STORAGE_KEY)?.trim();
    return clean || undefined;
  } catch {
    return undefined;
  }
}

export function writeRememberedPairUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = url.trim();
    if (clean) {
      window.localStorage.setItem(PAIR_URL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(PAIR_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode restrictions.
  }
}

/**
 * Builds a one-click browser enrollment URL whose secret token lives strictly
 * inside the `#` fragment so static web hosts and HTTP logs never see it.
 */
export function buildEnrollmentLink(input: EnrollmentLinkInput): string {
  const validated = normalizeGatewayBaseUrl(input.gatewayUrl, {
    allowInsecureHttp: false,
  });
  if (!validated.ok) {
    throw new Error(validated.message);
  }
  const webBase = (input.webUrl?.trim() || DEFAULT_REMOTE_WEB_URL).replace(
    /\/+$/,
    '',
  );
  const name = input.name.trim() || 'Local';
  const token = input.token.trim();
  return `${webBase}/#nodeName=${encodeURIComponent(name)}&gatewayUrl=${encodeURIComponent(validated.baseUrl)}&gatewayToken=${encodeURIComponent(token)}`;
}

/**
 * Renders a crisp inline SVG QR code using the catalog `uqr` library.
 */
export function renderEnrollmentQrSvg(url: string): string {
  return renderSVG(url, {
    border: 1,
    ecc: 'M',
  });
}
