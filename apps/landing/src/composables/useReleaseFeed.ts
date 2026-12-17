import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

export type OverallBuildState = 'building' | 'failed' | 'loading' | 'success';
export type WorkflowStatusKind = 'building' | 'failed' | 'success' | 'unknown';

export interface GitHubReleaseItem {
  draft?: boolean;
  html_url?: string;
  prerelease?: boolean;
  published_at?: string;
  tag_name?: string;
}

export interface GitHubWorkflowRunItem {
  conclusion?: null | string;
  display_title?: string;
  html_url?: string;
  id?: number;
  name?: string;
  status?: string;
  updated_at?: string;
}

export interface StableManifestPayload {
  pub_date?: string;
  version?: string;
}

export interface ReleaseStreamSummary {
  channel: 'cli' | 'desktop';
  publishedAt: string;
  tag: string;
  url: string;
  version: string;
}

export interface WorkflowRunSummary {
  id: number;
  labelKey: string;
  name: string;
  status: WorkflowStatusKind;
  title: string;
  updatedAt: string;
  url: string;
}

export interface ReleaseFeedSnapshot {
  cli: null | ReleaseStreamSummary;
  desktop: null | ReleaseStreamSummary;
  fetchedAt: number;
  overall: OverallBuildState;
  workflows: WorkflowRunSummary[];
}

export const GITHUB_RELEASES_URL =
  'https://github.com/operon-system/operon/releases';
export const RELEASE_FEED_URL = 'https://release.tuquet.com/';

const API_RELEASES_URL =
  'https://api.github.com/repos/operon-system/operon/releases?per_page=8';
const API_RUNS_URL =
  'https://api.github.com/repos/operon-system/operon/actions/runs?per_page=12';
const STABLE_MANIFEST_URL =
  'https://raw.githubusercontent.com/operon-system/operon/release-state/updates/stable/latest.json';

const CACHE_KEY = 'operon:landing:release-feed:v1';
const CACHE_TTL_MS = 90_000;
const BUILDING_CACHE_TTL_MS = 30_000;

export const TRACKED_WORKFLOWS = [
  {
    key: 'Release: console desktop binaries',
    labelKey: 'landing.releaseWfDesktop',
  },
  {
    key: 'Release: Operon CLI',
    labelKey: 'landing.releaseWfCli',
  },
  {
    key: 'Deploy: console pages',
    labelKey: 'landing.releaseWfPages',
  },
  {
    key: 'CI: rust workspace',
    labelKey: 'landing.releaseWfCoreCi',
  },
] as const;

export function normalizeWorkflowRunStatus(
  run: Pick<GitHubWorkflowRunItem, 'conclusion' | 'status'>,
): WorkflowStatusKind {
  if (
    run.status === 'in_progress' ||
    run.status === 'queued' ||
    run.status === 'waiting' ||
    run.status === 'requested'
  ) {
    return 'building';
  }
  if (run.status === 'completed') {
    if (run.conclusion === 'success') {
      return 'success';
    }
    if (
      run.conclusion === 'failure' ||
      run.conclusion === 'timed_out' ||
      run.conclusion === 'startup_failure' ||
      run.conclusion === 'action_required'
    ) {
      return 'failed';
    }
  }
  return 'unknown';
}

export function summarizeWorkflowRuns(runs: GitHubWorkflowRunItem[]): {
  overall: OverallBuildState;
  workflows: WorkflowRunSummary[];
} {
  const workflows: WorkflowRunSummary[] = [];

  for (const spec of TRACKED_WORKFLOWS) {
    const match = runs.find((run) => run.name === spec.key);
    if (!match) {
      continue;
    }
    workflows.push({
      id: typeof match.id === 'number' ? match.id : 0,
      labelKey: spec.labelKey,
      name: spec.key,
      status: normalizeWorkflowRunStatus(match),
      title: match.display_title?.trim() || spec.key,
      updatedAt: match.updated_at || '',
      url: match.html_url || `${GITHUB_RELEASES_URL}/actions`,
    });
  }

  let overall: OverallBuildState = 'loading';
  if (workflows.some((wf) => wf.status === 'building')) {
    overall = 'building';
  } else if (workflows.some((wf) => wf.status === 'failed')) {
    overall = 'failed';
  } else if (workflows.some((wf) => wf.status === 'success')) {
    overall = 'success';
  }

  return { overall, workflows };
}

function stripTagVersion(tag: string, prefix: string): string {
  return tag.startsWith(prefix) ? tag.slice(prefix.length) : tag;
}

export function parseReleaseStreams(
  releases: GitHubReleaseItem[],
  manifest?: null | StableManifestPayload,
): { cli: null | ReleaseStreamSummary; desktop: null | ReleaseStreamSummary } {
  const stable = releases.filter((item) => !item.draft && !item.prerelease);
  const desktopRelease = stable.find((item) =>
    item.tag_name?.startsWith('console-v'),
  );
  const cliRelease = stable.find((item) => item.tag_name?.startsWith('core-v'));

  let desktop: null | ReleaseStreamSummary = null;
  if (desktopRelease?.tag_name) {
    const version = stripTagVersion(desktopRelease.tag_name, 'console-v');
    desktop = {
      channel: 'desktop',
      publishedAt: desktopRelease.published_at || '',
      tag: desktopRelease.tag_name,
      url:
        desktopRelease.html_url ||
        `${GITHUB_RELEASES_URL}/tag/${desktopRelease.tag_name}`,
      version,
    };
  } else if (manifest?.version) {
    const cleanVersion = manifest.version.replace(/^v/, '');
    desktop = {
      channel: 'desktop',
      publishedAt: manifest.pub_date || '',
      tag: `console-v${cleanVersion}`,
      url: `${GITHUB_RELEASES_URL}/tag/console-v${cleanVersion}`,
      version: cleanVersion,
    };
  }

  const cli: null | ReleaseStreamSummary = cliRelease?.tag_name
    ? {
        channel: 'cli',
        publishedAt: cliRelease.published_at || '',
        tag: cliRelease.tag_name,
        url:
          cliRelease.html_url ||
          `${GITHUB_RELEASES_URL}/tag/${cliRelease.tag_name}`,
        version: stripTagVersion(cliRelease.tag_name, 'core-v'),
      }
    : null;

  return { cli, desktop };
}

export function formatRelativeTime(isoDate: string, locale: string): string {
  if (!isoDate) {
    return '';
  }
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return '';
  }
  const diffSeconds = Math.round((timestamp - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (absSeconds < 60) {
    return rtf.format(diffSeconds, 'second');
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return rtf.format(diffMinutes, 'minute');
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, 'hour');
  }
  return rtf.format(Math.round(diffHours / 24), 'day');
}

function readCachedFeed(): null | ReleaseFeedSnapshot {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as ReleaseFeedSnapshot;
    const ttl =
      parsed.overall === 'building' ? BUILDING_CACHE_TTL_MS : CACHE_TTL_MS;
    if (Date.now() - parsed.fetchedAt > ttl) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedFeed(snapshot: ReleaseFeedSnapshot) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

async function fetchJson<T>(
  url: string,
  signal: AbortSignal,
): Promise<null | T> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function useReleaseFeed() {
  const snapshot = ref<null | ReleaseFeedSnapshot>(null);
  const loading = ref(false);
  let activeController: AbortController | null = null;

  async function refresh(force = false) {
    if (typeof window === 'undefined') {
      return;
    }
    if (!force) {
      const cached = readCachedFeed();
      if (cached) {
        snapshot.value = cached;
        return;
      }
    }

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    loading.value = true;

    try {
      const [manifestData, releasesData, runsData] = await Promise.all([
        fetchJson<StableManifestPayload>(
          STABLE_MANIFEST_URL,
          controller.signal,
        ),
        fetchJson<GitHubReleaseItem[]>(API_RELEASES_URL, controller.signal),
        fetchJson<{ workflow_runs?: GitHubWorkflowRunItem[] }>(
          API_RUNS_URL,
          controller.signal,
        ),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      const releases = Array.isArray(releasesData) ? releasesData : [];
      const runs = Array.isArray(runsData?.workflow_runs)
        ? runsData.workflow_runs
        : [];
      const { cli, desktop } = parseReleaseStreams(releases, manifestData);
      const { overall, workflows } = summarizeWorkflowRuns(runs);

      const nextOverall: OverallBuildState =
        overall === 'loading' && desktop ? 'success' : overall;

      const nextSnapshot: ReleaseFeedSnapshot = {
        cli,
        desktop,
        fetchedAt: Date.now(),
        overall: nextOverall,
        workflows,
      };
      snapshot.value = nextSnapshot;
      if (desktop || cli || workflows.length > 0) {
        writeCachedFeed(nextSnapshot);
      }
    } finally {
      if (!controller.signal.aborted) {
        loading.value = false;
      }
    }
  }

  onMounted(() => {
    void refresh();
  });

  onBeforeUnmount(() => {
    activeController?.abort();
  });

  const versionLabel = computed(() => {
    const version =
      snapshot.value?.desktop?.version || snapshot.value?.cli?.version;
    return version ? `v${version}` : '';
  });

  const overallState = computed<OverallBuildState>(
    () => snapshot.value?.overall ?? 'loading',
  );

  return {
    loading,
    overallState,
    refresh,
    snapshot,
    versionLabel,
  };
}
