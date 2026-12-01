import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

import { defineConfig } from '@operon/vite-config';

import {
  extractRunnableJobs,
  scanGithubWorkflows,
} from '../../../scripts/lib/github-workflow-schema.mjs';

const ALLOWED_SUITES = new Set([
  'all',
  'console',
  'core',
  'docker',
  'glossary',
]);
const CI_LOG_PATTERN = /^ci-([a-z0-9-]+)\.log$/;

interface RawHistoryEntry {
  durationSeconds?: null | number;
  finishedAt?: null | string;
  gitRef?: string;
  jobId?: null | string;
  logFile?: string;
  runId?: string;
  runNumber?: number;
  startedAt?: string;
  status?: string;
  target?: string;
  title?: string;
  workflowId?: null | string;
}

function summarizeLogMetrics(logPath: string) {
  if (!fs.existsSync(logPath))
    return { errorCount: 0, jobsCount: 1, warnCount: 0 };
  const text = fs.readFileSync(logPath, 'utf8');
  let jobsCount = 0;
  let errorCount = 0;
  let warnCount = 0;
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.trimStart();
    if (t.startsWith('=== local-ci:')) jobsCount += 1;
    else if (
      t.startsWith('error:') ||
      t.startsWith('error[') ||
      t.startsWith('FAIL ') ||
      t.startsWith('[FAIL ') ||
      t.startsWith('TypeError:')
    ) {
      errorCount += 1;
    } else if (t.startsWith('warning:') || t.startsWith('warning[')) {
      warnCount += 1;
    }
  }
  return { errorCount, jobsCount: Math.max(1, jobsCount), warnCount };
}

function readRunHistory(
  logsDir: string,
  activeRunId: null | string,
  includeContent = true,
) {
  const runsDir = path.join(logsDir, 'runs');
  const historyPath = path.join(runsDir, 'history.json');
  if (!fs.existsSync(historyPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as {
      entries?: RawHistoryEntry[];
    };
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    return entries.map((entry) => {
      const logFile = path.basename(entry.logFile ?? '');
      const logPath = path.join(runsDir, logFile);
      const status =
        entry.status === 'running' && entry.runId !== activeRunId
          ? 'stopped'
          : (entry.status ?? 'stopped');
      if (includeContent) {
        const content =
          logFile && fs.existsSync(logPath)
            ? fs.readFileSync(logPath, 'utf8')
            : '';
        return { ...entry, content, logFile, status };
      }
      const metrics = logFile
        ? summarizeLogMetrics(logPath)
        : { errorCount: 0, jobsCount: 1, warnCount: 0 };
      return {
        ...entry,
        ...metrics,
        content: '',
        logFile,
        status,
      };
    });
  } catch {
    return [];
  }
}

function resolveCiLogsDir() {
  const ssotDir =
    process.env.DATA_DIR?.trim() || path.join(os.homedir(), '.operon');
  return path.join(ssotDir, 'logs', 'ci');
}

function readCiLogsPayload(
  activeSuite: null | string,
  activeRunId: null | string,
  repoRoot: string,
  includeContent = true,
) {
  const workflows = scanGithubWorkflows(repoRoot).filter(
    (w: { category: string }) => w.category === 'ci',
  );
  const logsDir = resolveCiLogsDir();
  if (!fs.existsSync(logsDir) || !fs.statSync(logsDir).isDirectory()) {
    return {
      cache: {},
      files: [],
      logsDir,
      runnerAvailable: true,
      runningRunIds: activeRunId ? [activeRunId] : [],
      runningSuites: activeSuite ? [activeSuite] : [],
      runsHistory: [],
      workflows,
    };
  }

  let cache: Record<string, unknown> = {};
  const cachePath = path.join(logsDir, '.ci-cache.json');
  if (fs.existsSync(cachePath)) {
    try {
      cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    } catch {
      cache = {};
    }
  }

  const runsHistory = readRunHistory(logsDir, activeRunId, includeContent);
  const files =
    includeContent && runsHistory.length === 0
      ? fs
          .readdirSync(logsDir, { withFileTypes: true })
          .flatMap((entry) => {
            if (!entry.isFile()) return [];
            const match = CI_LOG_PATTERN.exec(entry.name);
            if (!match) return [];
            const filePath = path.join(logsDir, entry.name);
            const stat = fs.statSync(filePath);
            return [
              {
                content: fs.readFileSync(filePath, 'utf8'),
                name: entry.name,
                sizeBytes: stat.size,
                suite: match[1] ?? '',
                updatedAt: stat.mtime.toISOString(),
              },
            ];
          })
          .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];

  return {
    cache,
    files,
    logsDir,
    runnerAvailable: true,
    runningRunIds: activeRunId ? [activeRunId] : [],
    runningSuites: activeSuite ? [activeSuite] : [],
    runsHistory,
    workflows,
  };
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function isSafeLogFilename(name: string): boolean {
  return (
    name.length > 0 &&
    !name.includes('..') &&
    !name.includes('/') &&
    !name.includes('\\')
  );
}

function deleteStandaloneRun(logsDir: string, runId: string): number {
  if (!fs.existsSync(logsDir) || !fs.statSync(logsDir).isDirectory()) return 0;
  const runsDir = path.join(logsDir, 'runs');
  const historyPath = path.join(runsDir, 'history.json');
  if (fs.existsSync(historyPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as {
        entries?: RawHistoryEntry[];
        nextRunNumber?: number;
      };
      const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
      const kept = entries.filter((entry) => {
        if (entry.runId !== runId) return true;
        const file = entry.logFile ?? '';
        if (isSafeLogFilename(file)) {
          fs.rmSync(path.join(runsDir, file), { force: true });
        }
        return false;
      });
      const removed = entries.length - kept.length;
      if (removed > 0) {
        fs.writeFileSync(
          historyPath,
          `${JSON.stringify({ ...parsed, entries: kept }, null, 2)}\n`,
        );
        return removed;
      }
    } catch {
      // Fall through to legacy log file removal
    }
  }
  const legacyName = `ci-${runId}.log`;
  if (CI_LOG_PATTERN.test(legacyName)) {
    const legacyPath = path.join(logsDir, legacyName);
    if (fs.existsSync(legacyPath)) {
      fs.rmSync(legacyPath, { force: true });
      return 1;
    }
  }
  return 0;
}

function clearStandaloneLogs(logsDir: string): number {
  if (!fs.existsSync(logsDir) || !fs.statSync(logsDir).isDirectory()) return 0;
  let deleted = 0;
  const runsDir = path.join(logsDir, 'runs');
  if (fs.existsSync(runsDir)) {
    for (const entry of fs.readdirSync(runsDir, { withFileTypes: true })) {
      if (
        entry.isFile() &&
        entry.name.startsWith('run-') &&
        entry.name.endsWith('.log')
      ) {
        fs.rmSync(path.join(runsDir, entry.name), { force: true });
        deleted += 1;
      }
    }
    const historyPath = path.join(runsDir, 'history.json');
    if (fs.existsSync(historyPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as {
          entries?: RawHistoryEntry[];
        };
        deleted = Math.max(deleted, parsed.entries?.length ?? 0);
        fs.writeFileSync(
          historyPath,
          `${JSON.stringify({ ...parsed, entries: [] }, null, 2)}\n`,
        );
      } catch {
        // Ignore parse failures on empty history
      }
    }
  }
  for (const entry of fs.readdirSync(logsDir, { withFileTypes: true })) {
    if (entry.isFile() && CI_LOG_PATTERN.test(entry.name)) {
      fs.rmSync(path.join(logsDir, entry.name), { force: true });
      deleted += 1;
    }
  }
  return deleted;
}

function createStandaloneCiPlugin(): Plugin {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
  const scriptPath = path.join(repoRoot, 'scripts', 'local-ci.mjs');
  let activeSuite: null | string = null;
  let activeRunId: null | string = null;

  return {
    name: 'operon-standalone-ci-runner',
    configureServer(server) {
      server.middlewares.use('/__local-ci/logs', (req, res, next) => {
        const [rawPath = '', rawQuery = ''] = (req.url ?? '').split('?');
        const rawSub = rawPath.replace(/^\/+/, '');
        if (req.method === 'GET') {
          if (rawSub) {
            const runId = decodeURIComponent(rawSub);
            const full = readRunHistory(resolveCiLogsDir(), activeRunId, true);
            const match = full.find(
              (item) =>
                item.runId === runId || String(item.runNumber) === runId,
            );
            sendJson(res, match ? 200 : 404, match ?? { error: 'Not found' });
            return;
          }
          const params = new URLSearchParams(rawQuery);
          const includeContent = params.get('includeContent') !== 'false';
          sendJson(
            res,
            200,
            readCiLogsPayload(
              activeSuite,
              activeRunId,
              repoRoot,
              includeContent,
            ),
          );
          return;
        }
        if (req.method === 'DELETE') {
          const logsDir = resolveCiLogsDir();
          if (!rawSub) {
            if (activeSuite) {
              sendJson(res, 409, { error: 'Cannot clear logs while active' });
              return;
            }
            sendJson(res, 200, { deleted: clearStandaloneLogs(logsDir) });
            return;
          }
          const runId = decodeURIComponent(rawSub);
          if (activeRunId && runId === activeRunId) {
            sendJson(res, 409, { error: 'Cannot delete active workflow run' });
            return;
          }
          const deleted = deleteStandaloneRun(logsDir, runId);
          sendJson(res, deleted > 0 ? 200 : 404, { deleted });
          return;
        }
        return next();
      });

      server.middlewares.use('/__local-ci/run', (req, res, next) => {
        if (req.method !== 'POST') return next();
        if (activeSuite) {
          sendJson(res, 409, {
            activeSuite,
            error: `CI suite "${activeSuite}" is already running`,
          });
          return;
        }
        void readJsonBody(req)
          .then((body) => {
            if (!fs.existsSync(scriptPath)) {
              sendJson(res, 404, { error: 'scripts/local-ci.mjs not found' });
              return;
            }

            const workflowId =
              typeof body.workflowId === 'string' ? body.workflowId.trim() : '';
            const jobId =
              typeof body.jobId === 'string' ? body.jobId.trim() : '';
            const suite =
              typeof body.suite === 'string' ? body.suite.trim() : 'all';

            let args: string[];
            let label: string;
            if (workflowId) {
              const schemas = scanGithubWorkflows(repoRoot);
              const wf = schemas.find(
                (item: { id: string }) => item.id === workflowId,
              );
              if (!wf) {
                sendJson(res, 400, {
                  error: `Unknown workflow: ${workflowId}`,
                });
                return;
              }
              if (extractRunnableJobs(wf, jobId || null).length === 0) {
                sendJson(res, 400, {
                  error: `No locally runnable jobs in workflow: ${workflowId}`,
                });
                return;
              }
              args = [scriptPath, '--workflow', workflowId];
              if (jobId) args.push('--job', jobId);
              args.push('--no-cache');
              label = jobId ? `${workflowId}:${jobId}` : workflowId;
            } else {
              if (!ALLOWED_SUITES.has(suite)) {
                sendJson(res, 400, { error: `Unsupported CI suite: ${suite}` });
                return;
              }
              args = [scriptPath, suite, '--no-cache'];
              label = suite;
            }

            const runId = crypto.randomUUID();
            activeSuite = label;
            activeRunId = runId;
            const child = spawn(process.execPath, args, {
              cwd: repoRoot,
              env: { ...process.env, OPERON_RUN_ID: runId },
              stdio: 'ignore',
              windowsHide: true,
            });
            const clearActive = () => {
              if (activeRunId === runId) {
                activeSuite = null;
                activeRunId = null;
              }
            };
            child.on('error', clearActive);
            child.on('exit', clearActive);
            sendJson(res, 202, { runId, started: true, suite: label });
          })
          .catch(next);
      });
    },
  };
}

export default defineConfig(async () => {
  return {
    application: {
      html: true,
      pwa: false,
    },
    vite: {
      plugins: [createStandaloneCiPlugin()],
      server: {
        cors: true,
        host: true,
        port: 5325,
      },
    },
  };
});
