import { afterEach, describe, expect, it } from 'vitest';

import {
  buildEnrollmentLink,
  readRememberedPairUrl,
  renderEnrollmentQrSvg,
  writeRememberedPairUrl,
} from '../utils/enrollment-qr';

describe('enrollment-qr helper', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('builds a hash-fragment enrollment link and blocks insecure remote http', () => {
    const link = buildEnrollmentLink({
      gatewayUrl: 'https://pc-home.ts.net/',
      name: 'PC Home',
      token: 'opn_tok_abc+1=2',
    });
    expect(link).toBe(
      'https://browser.tuquet.com/#nodeName=PC%20Home&gatewayUrl=https%3A%2F%2Fpc-home.ts.net&gatewayToken=opn_tok_abc%2B1%3D2',
    );
    expect(() =>
      buildEnrollmentLink({
        gatewayUrl: 'http://192.168.1.50:8765',
        name: 'Bad',
        token: 'opn_tok_x',
      }),
    ).toThrow(/Remote http:\/\//);
  });

  it('renders a valid inline SVG QR code and persists pair URL', () => {
    const svg = renderEnrollmentQrSvg(
      'https://browser.tuquet.com/#nodeName=PC&gatewayUrl=https%3A%2F%2Fpc.ts.net&gatewayToken=opn_tok_123',
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');

    writeRememberedPairUrl('https://pc.ts.net');
    expect(readRememberedPairUrl()).toBe('https://pc.ts.net');
    writeRememberedPairUrl('');
    expect(readRememberedPairUrl()).toBeUndefined();
  });
});
