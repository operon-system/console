import type { BrowsersSettings, RunnerIdentityResponse } from '@operon/sdk';

const DEFAULT_GRID_SETTINGS: BrowsersSettings['grid'] = {
  behavior: {
    autoRecycleSlots: true,
    enforceCdpBounds: true,
    scaleFactor: 1,
  },
  display: {
    margin: 8,
    monitorIndex: 0,
    offsetX: 0,
    offsetY: 0,
    screenHeight: 1080,
    screenWidth: 1920,
  },
  enabled: true,
  matrix: {
    columns: 3,
    rows: 2,
  },
  mode: 'auto',
};

export interface HostCapacitySummary {
  hostThreads: number;
  recommendedThreads: number;
  safeSessionLimit: number;
}

export function parseIntBounded(
  raw: unknown,
  fallback: number,
  min = 0,
  max?: number,
): number {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  if (max !== undefined && parsed > max) return max;
  return parsed;
}

export function computeHostCapacity(
  machineInfo: null | RunnerIdentityResponse['machine'],
): HostCapacitySummary {
  const hostThreads = Math.max(1, machineInfo?.cpuThreads ?? 4);
  const recommendedThreads = Math.min(
    4,
    Math.max(1, Math.floor(hostThreads / 2)),
  );
  const totalMb =
    (machineInfo?.totalMemory ?? 8 * 1024 * 1024 * 1024) / (1024 * 1024);
  const memCap = Math.floor(Math.max(0, totalMb - 2048) / 450);
  const cpuCap = hostThreads * 2;
  const safeSessionLimit = Math.max(1, Math.min(memCap, cpuCap));
  return {
    hostThreads,
    recommendedThreads,
    safeSessionLimit,
  };
}

export function buildBrowserSettingsInitialValues(
  record: BrowsersSettings | null,
): Record<string, any> {
  return {
    autoClearCacheOnStop: Boolean(
      record?.lifecycle.autoClearCacheOnStop ?? true,
    ),
    blockImages: Boolean(record?.optimization.blockImages),
    bypassList: record?.network.bypassList ?? '',
    cpuThreads: String(record?.resources.cpuThreads ?? 0),
    disableDevShmUsage: Boolean(
      record?.optimization.disableDevShmUsage ?? true,
    ),
    disableGpu: Boolean(record?.optimization.disableGpu),
    diskCacheSizeMb: String(record?.optimization.diskCacheSizeMb ?? 0),
    extraFlags: (record?.engine.extraFlags ?? []).join(' '),
    gracefulShutdownTimeoutSecs: String(
      record?.lifecycle.gracefulShutdownTimeoutSecs ?? 5,
    ),
    headless: Boolean(record?.engine.headless),
    idleSessionTimeoutSecs: String(
      record?.lifecycle.idleSessionTimeoutSecs ?? 0,
    ),
    jsHeapLimitMb: String(record?.resources.jsHeapLimitMb ?? 0),
    launchStaggerMs: String(record?.resources.launchStaggerMs ?? 500),
    launchTimeoutSecs: String(record?.lifecycle.launchTimeoutSecs ?? 30),
    maxConcurrentSessions: String(record?.resources.maxConcurrentSessions ?? 0),
    maxCpuPercent: String(record?.resources.maxCpuPercent ?? 90),
    minFreeMemoryMb: String(record?.resources.minFreeMemoryMb ?? 1024),
    muteAudio: Boolean(record?.optimization.muteAudio ?? true),
    proxyFailClosed: Boolean(record?.network.proxyFailClosed ?? true),
    proxyProbeTimeoutSecs: String(record?.network.proxyProbeTimeoutSecs ?? 10),
    startUrl: record?.engine.startUrl ?? '',
    userAgent: record?.engine.userAgent ?? '',
    webrtcMode: record?.network.webrtcMode || 'proxy_shielded',
  };
}

export function buildSaveBrowserSettingsPayload(
  values: Record<string, any>,
  existing: BrowsersSettings | null,
): BrowsersSettings {
  const flags = String(values.extraFlags ?? '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    engine: {
      extraFlags: flags,
      headless: Boolean(values.headless),
      runtimeVersion: existing?.engine.runtimeVersion ?? null,
      startUrl: String(values.startUrl ?? '').trim() || null,
      type: 'chromium',
      userAgent: String(values.userAgent ?? '').trim() || null,
    },
    grid: existing?.grid ?? DEFAULT_GRID_SETTINGS,
    lifecycle: {
      autoClearCacheOnStop: Boolean(values.autoClearCacheOnStop),
      gracefulShutdownTimeoutSecs: parseIntBounded(
        values.gracefulShutdownTimeoutSecs,
        5,
        1,
        30,
      ),
      idleSessionTimeoutSecs: parseIntBounded(
        values.idleSessionTimeoutSecs,
        0,
        0,
      ),
      launchTimeoutSecs: parseIntBounded(values.launchTimeoutSecs, 30, 10, 120),
    },
    network: {
      bypassList: String(values.bypassList ?? '').trim() || null,
      proxyFailClosed: Boolean(values.proxyFailClosed),
      proxyProbeTimeoutSecs: parseIntBounded(
        values.proxyProbeTimeoutSecs,
        10,
        2,
        60,
      ),
      webrtcMode: String(values.webrtcMode || 'proxy_shielded'),
    },
    optimization: {
      blockImages: Boolean(values.blockImages),
      disableDevShmUsage: Boolean(values.disableDevShmUsage),
      disableGpu: Boolean(values.disableGpu),
      diskCacheSizeMb: parseIntBounded(values.diskCacheSizeMb, 0, 0),
      muteAudio: Boolean(values.muteAudio),
    },
    resources: {
      cpuThreads: parseIntBounded(values.cpuThreads, 0, 0),
      jsHeapLimitMb: parseIntBounded(values.jsHeapLimitMb, 0, 0),
      launchStaggerMs: parseIntBounded(values.launchStaggerMs, 500, 0, 10_000),
      maxConcurrentSessions: parseIntBounded(
        values.maxConcurrentSessions,
        0,
        0,
      ),
      maxCpuPercent: parseIntBounded(values.maxCpuPercent, 90, 0, 100),
      minFreeMemoryMb: parseIntBounded(values.minFreeMemoryMb, 1024, 0),
    },
    workspaceDefaults: existing?.workspaceDefaults ?? {},
  };
}
