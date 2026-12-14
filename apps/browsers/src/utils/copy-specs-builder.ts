import type { BrowserProfileRecord } from '../api/browsers';

export type CopySpecFieldKey =
  | 'brand'
  | 'cdpPort'
  | 'group'
  | 'hasCookiesDb'
  | 'hw'
  | 'id'
  | 'lang'
  | 'name'
  | 'os'
  | 'pid'
  | 'proxy'
  | 'runtime'
  | 'seed'
  | 'status'
  | 'storageMode'
  | 'tags'
  | 'tz'
  | 'ua'
  | 'userDataDir'
  | 'webrtc'
  | 'ws';

export type CopySpecFormat = 'csv' | 'json' | 'kv';
export type CopySpecPresetId = 'agent' | 'all' | 'minimal';

export interface CopySpecFieldDefinition {
  key: CopySpecFieldKey;
  labelKey: string;
}

export interface BrowserCopySpecsOptions {
  delimiter: string;
  fields: CopySpecFieldKey[];
  format: CopySpecFormat;
  includeHeader: boolean;
  redactProxy: boolean;
}

export const COPY_SPECS_STORAGE_KEY = 'operon:browsers:copy-specs:v2';

const PROXY_AUTH_PREFIX_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/@:]+:[^/@]*)@/;

export const COPY_SPEC_FIELDS: readonly CopySpecFieldDefinition[] = [
  { key: 'id', labelKey: 'browsers.col_id' },
  { key: 'name', labelKey: 'browsers.col_profile' },
  { key: 'status', labelKey: 'browsers.col_status' },
  { key: 'storageMode', labelKey: 'browsers.copy_specs_field_storage' },
  { key: 'hasCookiesDb', labelKey: 'browsers.copy_specs_field_cookies' },
  { key: 'userDataDir', labelKey: 'browsers.copy_specs_field_dir' },
  { key: 'proxy', labelKey: 'browsers.col_proxy' },
  { key: 'tz', labelKey: 'browsers.col_timezone' },
  { key: 'lang', labelKey: 'browsers.col_lang' },
  { key: 'os', labelKey: 'browsers.col_os' },
  { key: 'brand', labelKey: 'browsers.col_brand' },
  { key: 'seed', labelKey: 'browsers.col_seed' },
  { key: 'runtime', labelKey: 'browsers.col_runtime_version' },
  { key: 'hw', labelKey: 'browsers.copy_specs_field_hw' },
  { key: 'webrtc', labelKey: 'browsers.col_webrtc' },
  { key: 'ua', labelKey: 'browsers.col_user_agent' },
  { key: 'pid', labelKey: 'browsers.col_pid' },
  { key: 'cdpPort', labelKey: 'browsers.col_port' },
  { key: 'group', labelKey: 'browsers.col_group' },
  { key: 'tags', labelKey: 'browsers.col_tags' },
  { key: 'ws', labelKey: 'browsers.field_workspace' },
];

export const AGENT_DIAGNOSTIC_FIELDS: readonly CopySpecFieldKey[] = [
  'id',
  'name',
  'status',
  'storageMode',
  'hasCookiesDb',
  'userDataDir',
  'proxy',
  'tz',
  'lang',
  'os',
  'brand',
  'seed',
  'runtime',
  'webrtc',
  'ua',
];

export const MINIMAL_SPEC_FIELDS: readonly CopySpecFieldKey[] = [
  'id',
  'name',
  'status',
  'proxy',
  'storageMode',
  'hasCookiesDb',
];

export const ALL_SPEC_FIELDS: readonly CopySpecFieldKey[] =
  COPY_SPEC_FIELDS.map((f) => f.key);

const VALID_FIELD_SET = new Set<string>(ALL_SPEC_FIELDS);

export const DELIMITER_PRESETS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: ',', value: ',' },
  { label: '|', value: '|' },
  { label: ';', value: ';' },
  { label: 'Tab', value: '\t' },
];

export function createDefaultCopySpecsOptions(): BrowserCopySpecsOptions {
  return {
    delimiter: ',',
    fields: [...AGENT_DIAGNOSTIC_FIELDS],
    format: 'csv',
    includeHeader: true,
    redactProxy: true,
  };
}

export function loadCopySpecsOptions(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage ===
  'undefined'
    ? undefined
    : localStorage,
): BrowserCopySpecsOptions {
  const fallback = createDefaultCopySpecsOptions();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(COPY_SPECS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Omit<
      Partial<BrowserCopySpecsOptions>,
      'format'
    > & {
      format?: string;
    };
    const validFields = Array.isArray(parsed.fields)
      ? parsed.fields.filter(
          (k): k is CopySpecFieldKey =>
            typeof k === 'string' && VALID_FIELD_SET.has(k),
        )
      : fallback.fields;
    let format: CopySpecFormat = fallback.format;
    if (parsed.format === 'csv' || parsed.format === 'values') {
      format = 'csv';
    } else if (parsed.format === 'kv' || parsed.format === 'json') {
      format = parsed.format;
    }
    const delimiter =
      typeof parsed.delimiter === 'string'
        ? parsed.delimiter
        : fallback.delimiter;
    const includeHeader =
      typeof parsed.includeHeader === 'boolean'
        ? parsed.includeHeader
        : fallback.includeHeader;
    const redactProxy =
      typeof parsed.redactProxy === 'boolean'
        ? parsed.redactProxy
        : fallback.redactProxy;
    return {
      delimiter,
      fields: validFields.length > 0 ? validFields : fallback.fields,
      format,
      includeHeader,
      redactProxy,
    };
  } catch {
    return fallback;
  }
}

export function saveCopySpecsOptions(
  options: BrowserCopySpecsOptions,
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage ===
  'undefined'
    ? undefined
    : localStorage,
): void {
  if (!storage) return;
  try {
    storage.setItem(COPY_SPECS_STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function applyCopySpecsPreset(
  current: BrowserCopySpecsOptions,
  preset: CopySpecPresetId,
): BrowserCopySpecsOptions {
  if (preset === 'all') {
    return { ...current, fields: [...ALL_SPEC_FIELDS] };
  }
  if (preset === 'minimal') {
    return { ...current, fields: [...MINIMAL_SPEC_FIELDS] };
  }
  return { ...current, fields: [...AGENT_DIAGNOSTIC_FIELDS] };
}

function maskProxyUri(raw?: null | string): string {
  const val = raw?.trim() || '';
  if (!val) return '';
  return val.replace(PROXY_AUTH_PREFIX_RE, '$1***@');
}

function resolveRawFieldValue(
  profile: BrowserProfileRecord,
  key: CopySpecFieldKey,
  resolveProxyUri: (profile: BrowserProfileRecord) => null | string | undefined,
  redactProxy: boolean,
): boolean | null | number | string | string[] {
  const fp = profile.fingerprintConfig ?? {};
  switch (key) {
    case 'brand': {
      const b = fp.brand || 'Chrome';
      return fp.brandVersion ? `${b} ${fp.brandVersion}` : b;
    }
    case 'cdpPort': {
      return profile.debuggingPort ?? null;
    }
    case 'group': {
      return profile.groupName || 'default';
    }
    case 'hasCookiesDb': {
      return profile.hasCookiesDb ?? null;
    }
    case 'hw': {
      return `${fp.hardwareConcurrency ?? 8}c/${fp.deviceMemoryGb ?? 16}GB ${fp.screenWidth ?? 1920}x${fp.screenHeight ?? 1080}@${fp.devicePixelRatio ?? 1}`;
    }
    case 'id': {
      return profile.id;
    }
    case 'lang': {
      return fp.lang || 'auto';
    }
    case 'name': {
      return profile.name;
    }
    case 'os': {
      const p = fp.osPlatform || 'windows';
      return fp.osVersion ? `${p} ${fp.osVersion}` : p;
    }
    case 'pid': {
      return profile.pid ?? null;
    }
    case 'proxy': {
      const raw = resolveProxyUri(profile)?.trim() || '';
      if (!raw) return 'direct';
      return redactProxy ? maskProxyUri(raw) : raw;
    }
    case 'runtime': {
      return profile.runtimeVersion || 'active';
    }
    case 'seed': {
      return fp.seed ?? null;
    }
    case 'status': {
      return profile.isRunning ? 'running' : 'stopped';
    }
    case 'storageMode': {
      return profile.storageMode ?? 'unknown';
    }
    case 'tags': {
      return profile.tags;
    }
    case 'tz': {
      return profile.timezone || 'host';
    }
    case 'ua': {
      return profile.userAgent || 'auto';
    }
    case 'userDataDir': {
      return profile.userDataDir ?? null;
    }
    case 'webrtc': {
      return fp.webrtcMode || 'proxy_shielded';
    }
    case 'ws': {
      return profile.workspaceId;
    }
  }
}

function stringifyTextField(
  val: boolean | null | number | string | string[],
): string {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) return val.join(', ');
  return String(val);
}

/** RFC-4180 cell escaping for `,` or custom delimiters. */
export function escapeDelimitedCell(value: string, delimiter: string): string {
  if (
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    (delimiter.length > 0 && value.includes(delimiter))
  ) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function buildRowObject(
  profile: BrowserProfileRecord,
  orderedKeys: readonly CopySpecFieldKey[],
  resolveProxyUri: (profile: BrowserProfileRecord) => null | string | undefined,
  redactProxy: boolean,
): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const key of orderedKeys) {
    obj[key] = resolveRawFieldValue(profile, key, resolveProxyUri, redactProxy);
  }
  return obj;
}

/**
 * Formats a single browser profile as a one-line string (`csv` data row, `kv`, or `json`).
 */
export function formatBrowserSpecLine(
  profile: BrowserProfileRecord,
  options: BrowserCopySpecsOptions,
  resolveProxyUri: (profile: BrowserProfileRecord) => null | string | undefined,
): string {
  const orderedKeys = ALL_SPEC_FIELDS.filter((key) =>
    options.fields.includes(key),
  );
  if (orderedKeys.length === 0) return '';

  if (options.format === 'json') {
    return JSON.stringify(
      buildRowObject(
        profile,
        orderedKeys,
        resolveProxyUri,
        options.redactProxy,
      ),
    );
  }

  const sep = options.delimiter === '' ? ',' : options.delimiter;
  const parts = orderedKeys.map((key) => {
    const rawText = stringifyTextField(
      resolveRawFieldValue(profile, key, resolveProxyUri, options.redactProxy),
    );
    if (options.format === 'kv') {
      return `${key}=${rawText.replaceAll(/[\r\n]+/g, ' ') || 'none'}`;
    }
    return escapeDelimitedCell(rawText, sep);
  });
  return parts.join(sep);
}

export function formatBrowserSpecsCsvHeader(
  options: Pick<BrowserCopySpecsOptions, 'delimiter' | 'fields'>,
): string {
  const orderedKeys = ALL_SPEC_FIELDS.filter((key) =>
    options.fields.includes(key),
  );
  if (orderedKeys.length === 0) return '';
  const sep = options.delimiter === '' ? ',' : options.delimiter;
  return orderedKeys.map((key) => escapeDelimitedCell(key, sep)).join(sep);
}

/**
 * Formats one or more profiles. In `csv` mode, line 1 is always the RFC-4180 header row
 * followed by one line per profile; in `json` mode, returns an object (1 row) or JSON array (2+ rows).
 */
export function buildBrowserSpecsOutput(
  targets: readonly BrowserProfileRecord[],
  options: BrowserCopySpecsOptions,
  resolveProxyUri: (profile: BrowserProfileRecord) => null | string | undefined,
): string {
  const orderedKeys = ALL_SPEC_FIELDS.filter((key) =>
    options.fields.includes(key),
  );
  if (orderedKeys.length === 0 || targets.length === 0) return '';

  if (options.format === 'json') {
    if (targets.length === 1 && targets[0]) {
      return JSON.stringify(
        buildRowObject(
          targets[0],
          orderedKeys,
          resolveProxyUri,
          options.redactProxy,
        ),
      );
    }
    return JSON.stringify(
      targets.map((target) =>
        buildRowObject(
          target,
          orderedKeys,
          resolveProxyUri,
          options.redactProxy,
        ),
      ),
      null,
      2,
    );
  }

  const sep = options.delimiter === '' ? ',' : options.delimiter;
  const lines: string[] = [];
  if (options.format === 'csv') {
    const header = orderedKeys
      .map((key) => escapeDelimitedCell(key, sep))
      .join(sep);
    if (header) lines.push(header);
  }
  for (const target of targets) {
    const line = formatBrowserSpecLine(target, options, resolveProxyUri);
    if (line) lines.push(line);
  }
  return lines.join('\n');
}
