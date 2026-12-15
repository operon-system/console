export type ClientOs = 'linux' | 'macos' | 'windows';

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
  };
}

function matchOs(value?: string): ClientOs | undefined {
  if (!value) return undefined;
  const lower = value.toLowerCase();
  if (lower.includes('mac') || lower.includes('darwin')) return 'macos';
  if (lower.includes('linux') || lower.includes('x11')) return 'linux';
  if (lower.includes('win')) return 'windows';
  return undefined;
}

/**
 * Detect the visitor's desktop OS from modern `userAgentData`, `platform`, and
 * `userAgent` hints in priority order, defaulting to `windows`.
 */
export function detectClientOs(
  hints?: Partial<{
    platform: string;
    uaDataPlatform: string;
    userAgent: string;
  }>,
): ClientOs {
  const nav =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as NavigatorWithUAData);
  const sources = hints
    ? [hints.uaDataPlatform, hints.platform, hints.userAgent]
    : [nav?.userAgentData?.platform, nav?.platform, nav?.userAgent];

  for (const source of sources) {
    const detected = matchOs(source);
    if (detected) return detected;
  }
  return 'windows';
}

const OS_DISPLAY_NAMES: Record<ClientOs, string> = {
  linux: 'Linux',
  macos: 'macOS',
  windows: 'Windows',
};

export function getClientOsLabel(os: ClientOs): string {
  return OS_DISPLAY_NAMES[os];
}

export function getPrioritizedOsList(os: ClientOs): string {
  if (os === 'macos') {
    return 'macOS · Windows · Linux';
  }
  if (os === 'linux') {
    return 'Linux · macOS · Windows';
  }
  return 'Windows · macOS · Linux';
}
