import type {
  CiCacheEntry,
  CiLogFileEntry,
  CiLogsApiResponse,
  CiRunHistoryItem,
  WorkflowSchema,
} from '../api/ci-logs';

export type CiLineSeverity = 'error' | 'info' | 'pass' | 'warn';
export type CiRunStatus = 'empty' | 'fail' | 'pass' | 'running' | 'stopped';
export type CiStepStatus = 'fail' | 'pass' | 'running' | 'stopped';
export type CiSeverityFilter = 'all' | 'error' | 'summary' | 'warn';

export interface CiLogLine {
  lineNo: number;
  noise: boolean;
  packageTag: null | string;
  severity: CiLineSeverity;
  text: string;
}

export interface CiStepBlock {
  command: string;
  errorCount: number;
  exitCode: null | number;
  lines: CiLogLine[];
  name: string;
  seconds: null | number;
  startedAt: null | string;
  startLine: number;
  status: CiStepStatus;
  warnCount: number;
}

export interface CiLogRun {
  cacheAt: null | string;
  cacheHash: null | string;
  errorCount: number;
  filename: string;
  gitRef: string;
  lineCount: number;
  rawContent: string;
  sizeBytes: number;
  status: CiRunStatus;
  steps: CiStepBlock[];
  suite: string;
  summaryLines: string[];
  timestamp: string;
  totalSeconds: null | number;
  updatedAt: string;
  warnCount: number;
}

export interface HighlightSegment {
  match: boolean;
  text: string;
}

export interface WorkflowRunRecord {
  durationSeconds: null | number;
  errorCount: number;
  finishedAt: null | string;
  gitRef: string;
  jobId: null | string;
  jobs: CiLogRun[];
  jobsCount?: number;
  logFile: string;
  rawContent: string;
  runId: string;
  runNumber: number;
  startedAt: string;
  status: CiRunStatus;
  target: string;
  title: string;
  warnCount: number;
  workflowId: null | string;
}

const SUITE_ORDER = ['glossary', 'core', 'console', 'docker'];
const HEADER_RE = /^=== local-ci: (\S+) \(([^,]+), ([^)]+)\) ===$/;
const STEP_RE = /^> \[([^\]]+)\] (?:\((\d{4}-\d{2}-\d{2}T[^)]+)\) )?(.+)$/;
const SUMMARY_RE = /^--- Summary: (\S+) \(([\d.]+)s\) ---$/;
const STEP_RESULT_RE = /^\[(PASS|FAIL (\d+))\] (.+?) \(([\d.]+)s\)$/;

export function computeElapsedSeconds(
  startIso: null | string | undefined,
  nowMs: number,
): null | number {
  if (!startIso) return null;
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs)) return null;
  return Math.max(0, (nowMs - startMs) / 1000);
}

export function formatLiveSeconds(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  if (whole < 60) return `${whole}s`;
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

const ERROR_PATTERNS = [
  /\[FAIL \d+\]/,
  /^error(?:\[[^\]]+\])?:/i,
  /^\s*error\s+/i,
  /^Caused by:/,
  /Access is denied/i,
  /ELIFECYCLE/,
  /^\[FATAL\]/,
  /^\s*[✗×]\s/,
  /Test Files\s+\d+\s+failed/i,
];

const WARN_PATTERNS = [
  /^warning:/i,
  /\bWARN\b/,
  /ExperimentalWarning/,
  /DeprecationWarning/,
];

const PASS_PATTERNS = [
  /^\[PASS\]/,
  /^\s*[✓✅]\s/,
  /Test Files\s+\d+\s+passed/i,
  /\d+ passed \(/,
];

const NOISE_PATTERNS = [
  /cache hit, replaying logs/,
  /LF will be replaced by CRLF the next time Git touches it/,
];

export function classifyLineSeverity(text: string): CiLineSeverity {
  if (ERROR_PATTERNS.some((re) => re.test(text))) return 'error';
  if (WARN_PATTERNS.some((re) => re.test(text))) return 'warn';
  if (PASS_PATTERNS.some((re) => re.test(text))) return 'pass';
  return 'info';
}

export function isNoiseLine(text: string): boolean {
  return NOISE_PATTERNS.some((re) => re.test(text));
}

export function extractPackageTag(text: string): null | string {
  const pkgMatch = text.match(/@operon(?:-core)?\/[a-z0-9-]+/);
  if (pkgMatch) return pkgMatch[0];
  const crateMatch = text.match(/\bcrates\/[a-z0-9_-]+/);
  if (crateMatch) return crateMatch[0];
  const appMatch = text.match(/\b(?:apps|packages)\/[a-z0-9@._/-]+/);
  return appMatch ? appMatch[0].split('/').slice(0, 2).join('/') : null;
}

function finalizeRunStatus(
  steps: CiStepBlock[],
  inSummary: boolean,
  hasTimestamp: boolean,
): CiRunStatus {
  if (steps.some((step) => step.status === 'fail')) return 'fail';
  if (inSummary && steps.length > 0) return 'pass';
  if (steps.length === 0 && !inSummary && !hasTimestamp) return 'empty';
  return inSummary ? 'pass' : 'running';
}

function trimTrailingBlankLines(step: CiStepBlock) {
  while (step.lines.length > 0 && !step.lines.at(-1)?.text.trim()) {
    step.lines.pop();
  }
}

// A step closed by the next step starting has no summary line yet; its errors decide the verdict.
function closeStep(step: CiStepBlock, nextStartedAt?: null | string) {
  trimTrailingBlankLines(step);
  if (step.seconds === null && step.startedAt && nextStartedAt) {
    const endMs = Date.parse(nextStartedAt);
    if (!Number.isNaN(endMs)) {
      step.seconds = computeElapsedSeconds(step.startedAt, endMs);
    }
  }
  if (step.status !== 'running') return;
  step.status = step.errorCount > 0 ? 'fail' : 'pass';
}

export function parseCiLogFile(
  file: CiLogFileEntry,
  cacheEntry: CiCacheEntry | null = null,
): CiLogRun {
  const rawLines = file.content.split(/\r?\n/);
  const run: CiLogRun = {
    suite: file.suite,
    filename: file.name,
    timestamp: '',
    gitRef: '',
    status: 'empty',
    totalSeconds: null,
    cacheAt: cacheEntry?.at ?? null,
    cacheHash: cacheEntry?.hash ?? null,
    errorCount: 0,
    warnCount: 0,
    lineCount: rawLines.length,
    rawContent: file.content,
    sizeBytes: file.sizeBytes,
    updatedAt: file.updatedAt,
    steps: [],
    summaryLines: [],
  };

  let currentStep: CiStepBlock | null = null;
  let inSummary = false;

  for (const [idx, text] of rawLines.entries()) {
    const lineNo = idx + 1;
    const headerMatch = text.match(HEADER_RE);
    if (headerMatch) {
      run.suite = headerMatch[1] || run.suite;
      run.timestamp = headerMatch[2] || '';
      run.gitRef = headerMatch[3] || '';
      continue;
    }

    const summaryMatch = text.match(SUMMARY_RE);
    if (summaryMatch?.[2]) {
      if (currentStep) trimTrailingBlankLines(currentStep);
      inSummary = true;
      run.totalSeconds = Number.parseFloat(summaryMatch[2]);
      run.summaryLines.push(text);
      continue;
    }

    if (inSummary) {
      const resultMatch = text.match(STEP_RESULT_RE);
      if (resultMatch?.[1] && resultMatch[3] && resultMatch[4]) {
        run.summaryLines.push(text);
        const passed = resultMatch[1] === 'PASS';
        const exitCode = passed
          ? 0
          : Number.parseInt(resultMatch[2] ?? '1', 10);
        const stepName = resultMatch[3];
        const seconds = Number.parseFloat(resultMatch[4]);
        const target = run.steps.find((s) => s.name === stepName);
        if (target) {
          target.status = passed ? 'pass' : 'fail';
          target.exitCode = exitCode;
          target.seconds = seconds;
        }
      }
      continue;
    }

    const stepMatch = text.match(STEP_RE);
    if (stepMatch?.[1] && stepMatch[3]) {
      const stepStartedAt =
        stepMatch[2] ||
        (run.steps.length === 0 && run.timestamp ? run.timestamp : null);
      if (currentStep) closeStep(currentStep, stepStartedAt);
      currentStep = {
        name: stepMatch[1],
        command: stepMatch[3],
        status: 'running',
        exitCode: null,
        seconds: null,
        startedAt: stepStartedAt,
        startLine: lineNo,
        errorCount: 0,
        warnCount: 0,
        lines: [],
      };
      run.steps.push(currentStep);
      continue;
    }

    if (!currentStep) continue;
    if (currentStep.lines.length === 0 && !text.trim()) continue;

    const severity = classifyLineSeverity(text);
    if (severity === 'error') {
      run.errorCount += 1;
      currentStep.errorCount += 1;
    } else if (severity === 'warn') {
      run.warnCount += 1;
      currentStep.warnCount += 1;
    }

    currentStep.lines.push({
      lineNo,
      severity,
      noise: isNoiseLine(text),
      packageTag: extractPackageTag(text),
      text,
    });
  }

  if (currentStep) trimTrailingBlankLines(currentStep);
  run.status = finalizeRunStatus(run.steps, inSummary, Boolean(run.timestamp));
  return run;
}

export function parseCiLogsResponse(payload: CiLogsApiResponse): CiLogRun[] {
  const knownActive = Array.isArray(payload.runningSuites)
    ? new Set(payload.runningSuites)
    : null;
  const runs = payload.files.map((file) => {
    const run = parseCiLogFile(file, payload.cache[file.suite] ?? null);
    const isActive =
      knownActive === null ||
      knownActive.has(file.suite) ||
      knownActive.has('all');
    if (run.status === 'running' && !isActive) {
      run.status = 'stopped';
      for (const step of run.steps) {
        if (step.status === 'running') step.status = 'stopped';
      }
    }
    return run;
  });

  return runs.toSorted((a, b) => {
    const ia = SUITE_ORDER.indexOf(a.suite);
    const ib = SUITE_ORDER.indexOf(b.suite);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.suite.localeCompare(b.suite);
  });
}

export function buildSearchMatcher(
  query: string,
  regex: boolean,
): { error: null | string; matcher: null | RegExp } {
  const trimmed = query.trim();
  if (!trimmed) return { error: null, matcher: null };
  if (regex) {
    try {
      return { error: null, matcher: new RegExp(trimmed, 'gi') };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Invalid regex',
        matcher: null,
      };
    }
  }
  const escaped = trimmed.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  return { error: null, matcher: new RegExp(escaped, 'gi') };
}

export function lineMatchesFilter(
  line: CiLogLine,
  opts: {
    hideNoise: boolean;
    matcher: null | RegExp;
    scope: string;
    severity: CiSeverityFilter;
  },
): boolean {
  if (opts.hideNoise && line.noise) return false;
  if (opts.severity === 'error' && line.severity !== 'error') return false;
  if (
    opts.severity === 'warn' &&
    line.severity !== 'warn' &&
    line.severity !== 'error'
  ) {
    return false;
  }
  if (opts.scope && line.packageTag !== opts.scope) return false;
  if (opts.matcher) {
    opts.matcher.lastIndex = 0;
    return opts.matcher.test(line.text);
  }
  return true;
}

export function splitHighlightSegments(
  text: string,
  matcher: null | RegExp,
): HighlightSegment[] {
  if (!matcher) return [{ match: false, text }];
  matcher.lastIndex = 0;
  const segments: HighlightSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(matcher)) {
    const idx = m.index ?? 0;
    const token = m[0];
    if (!token) break;
    if (idx > last) {
      segments.push({ match: false, text: text.slice(last, idx) });
    }
    segments.push({ match: true, text: token });
    last = idx + token.length;
  }
  if (last < text.length) {
    segments.push({ match: false, text: text.slice(last) });
  }
  return segments.length > 0 ? segments : [{ match: false, text }];
}

const TRACE_ANCHOR_RE =
  /^\s*(?:error(?:\[[^\]]+\]|\s+TS\d+)?|Caused by|FAIL\b|[A-Z]\w*Error):/i;
const TRACE_CONTEXT_RE =
  /^\s*(?:at\s+|-->|\||Caused by:|\s*\^+|expected\b|found\b)/i;

/**
 * Extract the primary error line and surrounding stack/compiler context from a step.
 */
export function extractErrorTrace(lines: CiLogLine[], maxLines = 16): string {
  const startIdx = lines.findIndex(
    (line) => line.severity === 'error' || TRACE_ANCHOR_RE.test(line.text),
  );
  if (startIdx === -1) return '';

  const collected: string[] = [];
  for (
    let i = startIdx;
    i < lines.length && collected.length < maxLines;
    i += 1
  ) {
    const line = lines[i];
    if (!line) continue;
    const trimmed = line.text.trim();
    if (!trimmed) {
      if (collected.length > 0) break;
      continue;
    }
    if (
      i === startIdx ||
      line.severity === 'error' ||
      TRACE_ANCHOR_RE.test(line.text) ||
      TRACE_CONTEXT_RE.test(line.text) ||
      collected.length < 4
    ) {
      collected.push(line.text);
    } else {
      break;
    }
  }
  return collected.join('\n').trim();
}

/** Split a combined live stdout stream by `=== local-ci: <suite> ... ===` section headers. */
export function splitStreamBySuite(streamText: string): Record<string, string> {
  if (!streamText.trim()) return {};
  const sections: Record<string, string[]> = {};
  let currentSuite: null | string = null;

  for (const line of streamText.split(/\r?\n/)) {
    const match = line.match(HEADER_RE);
    if (match?.[1]) {
      currentSuite = match[1];
      sections[currentSuite] = [line];
      continue;
    }
    if (currentSuite) {
      sections[currentSuite]?.push(line);
    }
  }

  return Object.fromEntries(
    Object.entries(sections).map(([suite, lines]) => [suite, lines.join('\n')]),
  );
}

function finalizeInactiveJob(job: CiLogRun, isActive: boolean): CiLogRun {
  if (isActive || job.status !== 'running') return job;
  return {
    ...job,
    status: 'stopped',
    steps: job.steps.map((step) =>
      step.status === 'running' ? { ...step, status: 'stopped' } : step,
    ),
  };
}

function buildParsedJob(opts: {
  cache: Record<string, CiCacheEntry>;
  cacheKey?: string;
  content: string;
  isActive: boolean;
  logFile: string;
  suite: string;
  updatedAt: string;
}): CiLogRun {
  return finalizeInactiveJob(
    parseCiLogFile(
      {
        content: opts.content,
        name: opts.logFile,
        sizeBytes: opts.content.length,
        suite: opts.suite,
        updatedAt: opts.updatedAt,
      },
      opts.cache[opts.cacheKey ?? opts.suite] ?? null,
    ),
    opts.isActive,
  );
}

export function parseWorkflowRunJobs(
  rawContent: string,
  logFile: string,
  updatedAt: string,
  isActive: boolean,
  cache: Record<string, CiCacheEntry>,
  fallbackTarget: string,
): CiLogRun[] {
  if (!rawContent.trim()) return [];
  const sections = splitStreamBySuite(rawContent);
  const entries = Object.entries(sections);
  if (entries.length > 0) {
    return entries.map(([suite, content]) =>
      buildParsedJob({ cache, content, isActive, logFile, suite, updatedAt }),
    );
  }

  return [
    buildParsedJob({
      cache,
      cacheKey: fallbackTarget,
      content: rawContent,
      isActive,
      logFile,
      suite: fallbackTarget || 'run',
      updatedAt,
    }),
  ];
}

function normalizeRecordStatus(raw: string, isActive: boolean): CiRunStatus {
  if (isActive) return 'running';
  if (
    raw === 'pass' ||
    raw === 'fail' ||
    raw === 'stopped' ||
    raw === 'empty'
  ) {
    return raw;
  }
  return 'stopped';
}

function matchWorkflowForSuite(
  workflows: WorkflowSchema[],
  suite: string,
): null | WorkflowSchema {
  return (
    workflows.find(
      (wf) =>
        wf.id === suite || wf.jobs.some((job) => job.localSuite === suite),
    ) ?? null
  );
}

export function parseSingleWorkflowRunRecord(
  item: CiRunHistoryItem,
  opts: {
    cache?: Record<string, CiCacheEntry>;
    liveStreamRunId?: null | string;
    liveStreamText?: string;
    runningIds?: Set<string>;
    runningSuites?: Set<string>;
  } = {},
): WorkflowRunRecord {
  const liveRunId = opts.liveStreamRunId ?? null;
  const liveText = opts.liveStreamText ?? '';
  const runningIds = opts.runningIds ?? new Set<string>();
  const runningSuites = opts.runningSuites ?? new Set<string>();
  const cache = opts.cache ?? {};

  const hasLive = Boolean(liveRunId && item.runId === liveRunId && liveText);
  const itemContent = item.content ?? '';
  const rawContent =
    hasLive && liveText.length >= itemContent.length ? liveText : itemContent;
  const isActive =
    hasLive ||
    runningIds.has(item.runId) ||
    (item.status === 'running' &&
      (runningSuites.has(item.target) || runningSuites.has('all')));
  const jobs = rawContent
    ? parseWorkflowRunJobs(
        rawContent,
        item.logFile,
        item.finishedAt ?? item.startedAt,
        isActive,
        cache,
        item.target,
      )
    : [];
  const errorCount =
    rawContent || item.errorCount === undefined || item.errorCount === null
      ? jobs.reduce((sum, job) => sum + job.errorCount, 0)
      : item.errorCount;
  const warnCount =
    rawContent || item.warnCount === undefined || item.warnCount === null
      ? jobs.reduce((sum, job) => sum + job.warnCount, 0)
      : item.warnCount;
  const computedDuration =
    item.durationSeconds ??
    (jobs.some((job) => job.totalSeconds !== null)
      ? jobs.reduce((sum, job) => sum + (job.totalSeconds ?? 0), 0)
      : null);

  return {
    durationSeconds: computedDuration,
    errorCount,
    finishedAt: item.finishedAt ?? null,
    gitRef: item.gitRef || jobs[0]?.gitRef || '',
    jobId: item.jobId ?? null,
    jobs,
    jobsCount: jobs.length > 0 ? jobs.length : (item.jobsCount ?? 0),
    logFile: item.logFile,
    rawContent,
    runId: item.runId,
    runNumber: item.runNumber,
    startedAt: item.startedAt,
    status: normalizeRecordStatus(item.status, isActive),
    target: item.target,
    title: item.title,
    warnCount,
    workflowId: item.workflowId ?? null,
  };
}

export function parseWorkflowRunRecords(
  payload: CiLogsApiResponse,
  opts: {
    liveStreamRunId?: null | string;
    liveStreamText?: string;
  } = {},
): WorkflowRunRecord[] {
  const workflows = payload.workflows ?? [];
  const runningIds = new Set(payload.runningRunIds);
  const runningSuites = new Set(payload.runningSuites);

  if (Array.isArray(payload.runsHistory) && payload.runsHistory.length > 0) {
    return payload.runsHistory.map((item) =>
      parseSingleWorkflowRunRecord(item, {
        cache: payload.cache,
        liveStreamRunId: opts.liveStreamRunId,
        liveStreamText: opts.liveStreamText,
        runningIds,
        runningSuites,
      }),
    );
  }

  const legacyRuns = parseCiLogsResponse(payload).toSorted((a, b) =>
    (b.timestamp || b.updatedAt).localeCompare(a.timestamp || a.updatedAt),
  );
  return legacyRuns.map((run, idx) => {
    const wf = matchWorkflowForSuite(workflows, run.suite);
    const matchingJob = wf?.jobs.find((job) => job.localSuite === run.suite);
    return {
      durationSeconds: run.totalSeconds,
      errorCount: run.errorCount,
      finishedAt: run.status === 'running' ? null : run.updatedAt,
      gitRef: run.gitRef,
      jobId: matchingJob?.id ?? null,
      jobs: [run],
      logFile: run.filename,
      rawContent: run.rawContent,
      runId: run.suite,
      runNumber: legacyRuns.length - idx,
      startedAt: run.timestamp || run.updatedAt,
      status: run.status,
      target: run.suite,
      title: wf ? `${wf.name} (${run.suite})` : run.suite,
      warnCount: run.warnCount,
      workflowId: wf?.id ?? null,
    };
  });
}
