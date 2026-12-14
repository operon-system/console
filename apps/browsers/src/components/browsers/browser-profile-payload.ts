import type {
  BrowserProfileRecord,
  CreateBrowserInput,
  DriverSchemaField,
  FingerprintConfig,
  PatchBrowserPatch,
} from '../../api/browsers';

import {
  resolveViewportPresetValue,
  toDriverFieldFormName,
} from './driver-form-adapter';

export function parseCommaList(raw: unknown): string[] {
  const items = Array.isArray(raw)
    ? raw.map(String)
    : String(raw ?? '').split(',');
  return items.map((s) => s.trim()).filter(Boolean);
}

export function parseStartupFlags(raw: unknown): string[] {
  const text = String(raw ?? '').trim();
  if (!text) return [];
  return text.includes(',')
    ? parseCommaList(text)
    : text.split(/\s+/).filter(Boolean);
}

export function hasConfiguredProxy(form: Record<string, any>): boolean {
  const proxyId = String(form.proxyId ?? '').trim();
  if (proxyId && proxyId !== '__custom__') return true;
  return Boolean(String(form.proxy ?? '').trim());
}

export function buildProfileFingerprint(
  values: Record<string, any>,
  base: FingerprintConfig,
  activeFields: DriverSchemaField[],
  isEditMode: boolean,
): FingerprintConfig {
  const effectiveBase = isEditMode ? base : {};
  const activeKeySet = new Set(activeFields.map((f) => f.key));

  const customParams: Record<string, any> = {
    ...effectiveBase.customParams,
  };
  for (const field of activeFields) {
    if (field.storage !== 'custom_param') continue;
    const raw = values[toDriverFieldFormName(field)];
    const cleanStr = typeof raw === 'string' ? raw.trim() : raw;
    if (cleanStr !== undefined && cleanStr !== null && cleanStr !== '') {
      customParams[field.key] = cleanStr;
    } else if (
      isEditMode &&
      effectiveBase.customParams &&
      field.key in effectiveBase.customParams
    ) {
      customParams[field.key] = null;
    }
  }

  const pickStr = (key: string, prev?: null | string, clearable = false) => {
    if (!activeKeySet.has(key)) return prev ?? undefined;
    const raw = values[`fp__${key}`];
    if (raw === null || raw === undefined || raw === '__auto__') {
      return isEditMode && clearable && prev ? '' : undefined;
    }
    const val = String(raw).trim();
    if (!val) {
      return isEditMode && clearable && prev ? '' : undefined;
    }
    return val;
  };
  const pickNum = (key: string, prev?: null | number) => {
    if (!activeKeySet.has(key)) return prev ?? undefined;
    const raw = values[`fp__${key}`];
    if (raw === '' || raw === undefined || raw === null || raw === '__auto__') {
      return undefined;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  };

  let nextSpoofing: string[] | undefined =
    effectiveBase.disableSpoofing ?? undefined;
  if (activeKeySet.has('disableSpoofing')) {
    const arr = Array.isArray(values.fp__disableSpoofing)
      ? values.fp__disableSpoofing.map(String)
      : [];
    nextSpoofing = isEditMode || arr.length > 0 ? arr : undefined;
  }

  return {
    ...effectiveBase,
    acceptLang: pickStr('acceptLang', effectiveBase.acceptLang, true),
    brand: pickStr('brand', effectiveBase.brand),
    customParams:
      Object.keys(customParams).length > 0 ? customParams : undefined,
    deviceMemoryGb: pickNum('deviceMemoryGb', effectiveBase.deviceMemoryGb),
    devicePixelRatio: pickNum(
      'devicePixelRatio',
      effectiveBase.devicePixelRatio,
    ),
    disableSpoofing: nextSpoofing,
    hardwareConcurrency: pickNum(
      'hardwareConcurrency',
      effectiveBase.hardwareConcurrency,
    ),
    lang: pickStr('lang', effectiveBase.lang, true),
    osPlatform: pickStr('osPlatform', effectiveBase.osPlatform),
    osVersion: pickStr('osVersion', effectiveBase.osVersion),
    screenHeight: pickNum('screenHeight', effectiveBase.screenHeight),
    screenWidth: pickNum('screenWidth', effectiveBase.screenWidth),
    seed: pickNum('seed', effectiveBase.seed),
    webrtcMode: pickStr('webrtcMode', effectiveBase.webrtcMode),
  };
}

export function buildProfileInitialValues(
  target: BrowserProfileRecord | null,
): {
  baseFp: FingerprintConfig;
  values: Record<string, any>;
} {
  if (!target) {
    return {
      baseFp: {},
      values: {
        autoOsPlatform: 'auto',
        autoWebrtcMode: 'proxy_shielded',
        customId: '',
        extensionsRaw: '',
        fingerprintMode: 'auto',
        fp__brand: 'Chrome',
        fp__devicePixelRatio: '1',
        fp__disableSpoofing: [],
        fp__hardwareConcurrency: '8',
        fp__osPlatform: 'windows',
        fp__webrtcMode: 'proxy_shielded',
        groupName: 'default',
        name: '',
        proxy: '',
        proxyId: '__custom__',
        runtimeVersion: '__active__',
        selectedPresetId: '__none__',
        startupFlagsRaw: '',
        startupUrlsRaw: '',
        tagsRaw: '',
        timezone: '',
        userAgent: '',
        viewportPreset: '__auto__',
      },
    };
  }

  const fp = target.fingerprintConfig || {};
  const baseFp: FingerprintConfig = {
    ...fp,
    customParams: fp.customParams ? { ...fp.customParams } : undefined,
    disableSpoofing: fp.disableSpoofing ? [...fp.disableSpoofing] : undefined,
  };
  const customInit: Record<string, any> = {};
  for (const [k, v] of Object.entries(fp.customParams ?? {})) {
    customInit[`custom__${k}`] = v;
  }

  return {
    baseFp,
    values: {
      ...customInit,
      customId: target.id,
      extensionsRaw: (target.extensions || []).join(', '),
      fingerprintMode: 'custom',
      fp__acceptLang: fp.acceptLang || '',
      fp__brand: fp.brand || '__auto__',
      fp__deviceMemoryGb: fp.deviceMemoryGb,
      fp__devicePixelRatio: fp.devicePixelRatio
        ? String(fp.devicePixelRatio)
        : '__auto__',
      fp__disableSpoofing: [...(fp.disableSpoofing ?? [])],
      fp__hardwareConcurrency: fp.hardwareConcurrency
        ? String(fp.hardwareConcurrency)
        : '__auto__',
      fp__lang: fp.lang || '__auto__',
      fp__osPlatform: fp.osPlatform || '__auto__',
      fp__osVersion: fp.osVersion || '__auto__',
      fp__screenHeight: fp.screenHeight ?? '',
      fp__screenWidth: fp.screenWidth ?? '',
      fp__seed: fp.seed ?? '',
      fp__webrtcMode: fp.webrtcMode || 'proxy_shielded',
      groupName: target.groupName || 'default',
      name: target.name,
      proxy: target.proxyId ? '' : target.proxy || '',
      proxyId: target.proxyId || '__custom__',
      runtimeVersion: target.runtimeVersion || '__active__',
      selectedPresetId: '__none__',
      startupFlagsRaw: (target.startupFlags || []).join(' '),
      startupUrlsRaw: (target.startupUrls || []).join(', '),
      tagsRaw: target.tags.join(', '),
      timezone: target.timezone || '',
      userAgent: target.userAgent || '',
      viewportPreset: resolveViewportPresetValue(
        fp.screenWidth,
        fp.screenHeight,
      ),
      workspaceId: target.workspaceId || '',
    },
  };
}

export function normalizeSharedInputs(
  values: Record<string, any>,
  hasProxyOverride?: boolean,
) {
  const isCustomProxy = !values.proxyId || values.proxyId === '__custom__';
  const cleanProxy = isCustomProxy ? String(values.proxy ?? '').trim() : '';
  const cleanProxyId = isCustomProxy ? '' : String(values.proxyId ?? '');
  const hasProxy =
    hasProxyOverride === undefined
      ? Boolean(cleanProxy || cleanProxyId)
      : hasProxyOverride;
  const rawTz =
    !values.timezone || values.timezone === '__auto__'
      ? ''
      : String(values.timezone).trim();

  return {
    cleanGroup: String(values.groupName ?? '').trim() || 'default',
    cleanPreset:
      values.selectedPresetId && values.selectedPresetId !== '__none__'
        ? String(values.selectedPresetId)
        : undefined,
    cleanProxy,
    cleanProxyId,
    cleanRuntime:
      values.runtimeVersion && values.runtimeVersion !== '__active__'
        ? String(values.runtimeVersion)
        : null,
    cleanTz: hasProxy ? rawTz : '',
    cleanUa: String(values.userAgent ?? '').trim(),
    extensions: parseCommaList(values.extensionsRaw),
    startupFlags: parseStartupFlags(values.startupFlagsRaw),
    startupUrls: parseCommaList(values.startupUrlsRaw),
    tags: parseCommaList(values.tagsRaw),
    trimmedName: String(values.name ?? '').trim(),
  };
}

export function buildPatchBrowserPayload(
  values: Record<string, any>,
  base: FingerprintConfig,
  activeFields: DriverSchemaField[],
): { name: string; payload: PatchBrowserPatch } {
  const n = normalizeSharedInputs(values);
  return {
    name: n.trimmedName,
    payload: {
      extensions: n.extensions,
      fingerprintConfig: buildProfileFingerprint(
        values,
        base,
        activeFields,
        true,
      ),
      groupName: n.cleanGroup,
      name: n.trimmedName,
      preset: n.cleanPreset,
      proxy: n.cleanProxy || null,
      proxyId: n.cleanProxyId || null,
      runtimeVersion: n.cleanRuntime,
      startupFlags: n.startupFlags,
      startupUrls: n.startupUrls,
      tags: n.tags,
      timezone: n.cleanTz || null,
      userAgent: n.cleanUa || null,
    },
  };
}

export function buildCreateBrowserPayload(
  values: Record<string, any>,
  activeFields: DriverSchemaField[],
): { name: string; payload: Omit<CreateBrowserInput, 'workspaceId'> } {
  const n = normalizeSharedInputs(values);
  const isAuto = values.fingerprintMode === 'auto';
  const autoLang =
    values.fp__lang && values.fp__lang !== '__auto__'
      ? String(values.fp__lang).trim() || undefined
      : undefined;
  const autoAcceptLang =
    autoLang && String(values.fp__acceptLang ?? '').trim()
      ? String(values.fp__acceptLang).trim()
      : undefined;
  const fingerprintConfig: FingerprintConfig = isAuto
    ? {
        acceptLang: autoAcceptLang,
        lang: autoLang,
        osPlatform:
          values.autoOsPlatform && values.autoOsPlatform !== 'auto'
            ? String(values.autoOsPlatform)
            : undefined,
        webrtcMode: String(values.fp__webrtcMode || 'proxy_shielded'),
      }
    : buildProfileFingerprint(values, {}, activeFields, false);

  return {
    name: n.trimmedName,
    payload: {
      extensions: n.extensions.length > 0 ? n.extensions : undefined,
      fingerprintConfig,
      groupName: n.cleanGroup,
      id: String(values.customId ?? '').trim() || undefined,
      name: n.trimmedName,
      preset: n.cleanPreset,
      proxy: n.cleanProxy || undefined,
      proxyId: n.cleanProxyId || undefined,
      randomize: true,
      runtimeVersion: n.cleanRuntime ?? undefined,
      startupFlags: n.startupFlags.length > 0 ? n.startupFlags : undefined,
      startupUrls: n.startupUrls,
      tags: n.tags,
      timezone: n.cleanTz || undefined,
      userAgent: isAuto ? undefined : n.cleanUa || undefined,
    },
  };
}
