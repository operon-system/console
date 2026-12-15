import type { BrowserProfileRecord } from '../api/browsers';

export type CliLaunchMode = 'default' | 'driver' | 'extension';
export type CliPresetId = 'driver-cdp' | 'headless-json' | 'standard';
export type CliShellDialect = 'posix' | 'pwsh';

export interface BrowserCliCommandOptions {
  cdp: boolean;
  detach: boolean;
  force: boolean;
  foreground: boolean;
  headless: boolean;
  includeProxy: boolean;
  json: boolean;
  launchMode: CliLaunchMode;
  port?: number;
  redactCredentials: boolean;
  shell: CliShellDialect;
  skipProxyCheck: boolean;
  url: string;
}

export type CliCommandWarningCode =
  | 'cdp_extension_conflict'
  | 'force_auth_proxy'
  | 'foreground_gateway'
  | 'redacted_proxy';

const SAFE_BARE_ARG_RE = /^[\w./:@=+-]+$/;
const PROXY_AUTH_PREFIX_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/@:]+:[^/@]*)@/;

export function detectDefaultShell(): CliShellDialect {
  if (typeof navigator !== 'undefined') {
    const platform =
      `${navigator.platform || ''} ${navigator.userAgent || ''}`.toLowerCase();
    if (platform.includes('win')) {
      return 'pwsh';
    }
  }
  return 'posix';
}

export function createDefaultCliCommandOptions(
  shell: CliShellDialect = detectDefaultShell(),
): BrowserCliCommandOptions {
  return {
    cdp: false,
    detach: false,
    force: false,
    foreground: false,
    headless: false,
    includeProxy: false,
    json: false,
    launchMode: 'default',
    port: undefined,
    redactCredentials: true,
    shell,
    skipProxyCheck: false,
    url: '',
  };
}

export function applyCliPreset(
  current: BrowserCliCommandOptions,
  preset: CliPresetId,
): BrowserCliCommandOptions {
  const base = createDefaultCliCommandOptions(current.shell);
  base.url = current.url;
  base.includeProxy = current.includeProxy;
  base.redactCredentials = current.redactCredentials;

  switch (preset) {
    case 'driver-cdp': {
      return {
        ...base,
        cdp: true,
        launchMode: 'driver',
      };
    }
    case 'headless-json': {
      return {
        ...base,
        headless: true,
        json: true,
      };
    }
    case 'standard': {
      return base;
    }
  }
}

export function quoteCliArg(value: string, shell: CliShellDialect): string {
  if (value.length === 0) {
    return shell === 'pwsh' ? "''" : "''";
  }
  if (SAFE_BARE_ARG_RE.test(value)) {
    return value;
  }
  if (shell === 'pwsh') {
    return `'${value.replaceAll("'", "''")}'`;
  }
  return `'${value.replaceAll("'", String.raw`'\''`)}'`;
}

export function hasProxyCredentials(uri?: null | string): boolean {
  if (!uri) return false;
  return PROXY_AUTH_PREFIX_RE.test(uri.trim());
}

export function redactProxyCredentials(uri: string): string {
  return uri.trim().replace(PROXY_AUTH_PREFIX_RE, '$1***:***@');
}

function sanitizeCommentLabel(text: string): string {
  return text.replaceAll(/[\r\n]+/g, ' ').trim();
}

export function buildBrowserLaunchCommand(
  profile: Pick<BrowserProfileRecord, 'id' | 'name' | 'proxy'>,
  options: BrowserCliCommandOptions,
  resolvedProxyUri?: null | string,
): string {
  const args = [
    'opn',
    'browser',
    'launch',
    quoteCliArg(profile.id, options.shell),
  ];

  const targetUrl = options.url.trim();
  if (targetUrl) {
    args.push(quoteCliArg(targetUrl, options.shell));
  }

  if (options.launchMode !== 'default') {
    args.push('--mode', options.launchMode);
  }
  if (options.cdp) {
    args.push('--cdp');
  }
  if (
    typeof options.port === 'number' &&
    Number.isInteger(options.port) &&
    options.port > 0
  ) {
    args.push('--port', String(options.port));
  }
  if (options.headless) {
    args.push('--headless');
  }
  if (options.foreground) {
    args.push('--foreground');
  } else if (options.detach) {
    args.push('--detach');
  }
  if (options.force) {
    args.push('--force');
  }
  if (options.skipProxyCheck) {
    args.push('--skip-proxy-check');
  }
  if (options.json) {
    args.push('--json');
  }

  if (options.includeProxy) {
    const rawProxy = (resolvedProxyUri ?? profile.proxy ?? '').trim();
    if (rawProxy) {
      const proxyArg = options.redactCredentials
        ? redactProxyCredentials(rawProxy)
        : rawProxy;
      args.push('--proxy', quoteCliArg(proxyArg, options.shell));
    }
  }

  return args.join(' ');
}

export type CliCommandProfile = Pick<
  BrowserProfileRecord,
  'id' | 'name' | 'proxy'
>;

export function buildBrowserLaunchPreview<T extends CliCommandProfile>(
  profiles: T[],
  options: BrowserCliCommandOptions,
  resolveProxy?: (profile: T) => null | string | undefined,
): string {
  if (profiles.length === 0) return '';
  const target = profiles[0];
  if (profiles.length === 1 && target) {
    return buildBrowserLaunchCommand(target, options, resolveProxy?.(target));
  }
  return profiles
    .map((profile) => {
      const cmd = buildBrowserLaunchCommand(
        profile,
        options,
        resolveProxy?.(profile),
      );
      return `# ${sanitizeCommentLabel(profile.name)}\n${cmd}`;
    })
    .join('\n\n');
}

export function buildBrowserLaunchScript<T extends CliCommandProfile>(
  profiles: T[],
  options: BrowserCliCommandOptions,
  resolveProxy?: (profile: T) => null | string | undefined,
): string {
  const header =
    options.shell === 'pwsh'
      ? "$ErrorActionPreference = 'Stop'\n"
      : '#!/usr/bin/env bash\nset -euo pipefail\n';
  const body = profiles
    .map((profile) => {
      const cmd = buildBrowserLaunchCommand(
        profile,
        options,
        resolveProxy?.(profile),
      );
      return `# ${sanitizeCommentLabel(profile.name)}\n${cmd}`;
    })
    .join('\n\n');
  return `${header}\n${body}\n`;
}

export function getCliCommandWarnings<T extends CliCommandProfile>(
  profiles: T[],
  options: BrowserCliCommandOptions,
  resolveProxy?: (profile: T) => null | string | undefined,
): CliCommandWarningCode[] {
  const warnings: CliCommandWarningCode[] = [];
  if (options.foreground) {
    warnings.push('foreground_gateway');
  }
  if (options.launchMode === 'extension' && options.cdp) {
    warnings.push('cdp_extension_conflict');
  }

  const anyAuthProxy = profiles.some((p) =>
    hasProxyCredentials(resolveProxy?.(p) ?? p.proxy),
  );
  if (options.force && !options.foreground && anyAuthProxy) {
    warnings.push('force_auth_proxy');
  }
  if (options.includeProxy && options.redactCredentials && anyAuthProxy) {
    warnings.push('redacted_proxy');
  }
  return warnings;
}

export function resolveCliScriptFilename(
  profiles: Array<Pick<BrowserProfileRecord, 'id' | 'name'>>,
  shell: CliShellDialect,
): string {
  const ext = shell === 'pwsh' ? 'ps1' : 'sh';
  if (profiles.length === 1 && profiles[0]) {
    const slug = profiles[0].name
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, '-')
      .replaceAll(/^-+|-+$/g, '');
    return `launch-${slug || profiles[0].id}.${ext}`;
  }
  return `operon-launch-batch.${ext}`;
}
