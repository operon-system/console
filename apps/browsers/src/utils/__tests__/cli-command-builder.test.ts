import { describe, expect, it } from 'vitest';

import {
  applyCliPreset,
  buildBrowserLaunchCommand,
  buildBrowserLaunchPreview,
  buildBrowserLaunchScript,
  createDefaultCliCommandOptions,
  getCliCommandWarnings,
  quoteCliArg,
  redactProxyCredentials,
  resolveCliScriptFilename,
} from '../cli-command-builder';

const BASE_PROFILE = {
  id: 'prf_alpha01',
  name: "Account 'One' (VIP)",
  proxy: 'http://alice:s3cr3t@127.0.0.1:8080',
};

describe('cli-command-builder', () => {
  it('generates minimal gateway launch command by default', () => {
    const opts = createDefaultCliCommandOptions('pwsh');
    expect(buildBrowserLaunchCommand(BASE_PROFILE, opts)).toBe(
      'opn browser launch prf_alpha01',
    );
  });

  it('quotes URLs and special characters safely per shell dialect', () => {
    expect(quoteCliArg("https://x.com/q?a=1&b='hi'", 'pwsh')).toBe(
      "'https://x.com/q?a=1&b=''hi'''",
    );
    expect(quoteCliArg("https://x.com/q?a=1&b='hi'", 'posix')).toBe(
      String.raw`'https://x.com/q?a=1&b='\''hi'\'''`,
    );
  });

  it('emits optional flags and redacts proxy credentials unless disabled', () => {
    const base = applyCliPreset(
      createDefaultCliCommandOptions('posix'),
      'driver-cdp',
    );
    const cmd = buildBrowserLaunchCommand(BASE_PROFILE, {
      ...base,
      force: true,
      headless: true,
      includeProxy: true,
      json: true,
      port: 9225,
      redactCredentials: true,
      skipProxyCheck: true,
      url: 'https://example.com/login?next=/app',
    });

    expect(cmd).toBe(
      "opn browser launch prf_alpha01 'https://example.com/login?next=/app' --mode driver --cdp --port 9225 --headless --force --skip-proxy-check --json --proxy 'http://***:***@127.0.0.1:8080'",
    );

    const rawProxyCmd = buildBrowserLaunchCommand(BASE_PROFILE, {
      ...base,
      includeProxy: true,
      redactCredentials: false,
    });
    expect(rawProxyCmd).toContain('--proxy http://alice:s3cr3t@127.0.0.1:8080');
    expect(redactProxyCredentials('socks5://u:p@10.0.0.1:1080')).toBe(
      'socks5://***:***@10.0.0.1:1080',
    );
  });

  it('builds single preview, multi-profile script, and conflict warnings', () => {
    const opts = {
      ...createDefaultCliCommandOptions('pwsh'),
      cdp: true,
      force: true,
      foreground: false,
      includeProxy: true,
      launchMode: 'extension' as const,
      redactCredentials: true,
    };

    const preview = buildBrowserLaunchPreview(
      [BASE_PROFILE, { id: 'prf_beta02', name: 'Profile Two', proxy: null }],
      opts,
    );
    expect(preview).toContain("# Account 'One' (VIP)");
    expect(preview).toContain('opn browser launch prf_alpha01');
    expect(preview).toContain('opn browser launch prf_beta02');

    const psScript = buildBrowserLaunchScript([BASE_PROFILE], opts);
    expect(psScript.startsWith("$ErrorActionPreference = 'Stop'")).toBe(true);

    const shScript = buildBrowserLaunchScript([BASE_PROFILE], {
      ...opts,
      shell: 'posix',
    });
    expect(shScript.startsWith('#!/usr/bin/env bash\nset -euo pipefail')).toBe(
      true,
    );

    expect(getCliCommandWarnings([BASE_PROFILE], opts)).toEqual([
      'cdp_extension_conflict',
      'force_auth_proxy',
      'redacted_proxy',
    ]);

    expect(resolveCliScriptFilename([BASE_PROFILE], 'pwsh')).toBe(
      'launch-account-one-vip.ps1',
    );
    expect(
      resolveCliScriptFilename(
        [BASE_PROFILE, { id: 'prf_beta02', name: 'Two' }],
        'posix',
      ),
    ).toBe('operon-launch-batch.sh');
  });
});
