import {
  closeSync,
  fstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { MAX_PACK_BYTES, validateQuizPack } from '@operon/quiz-core';

export const MAX_PACK_FILE_BYTES = MAX_PACK_BYTES * 2;

function isJsonPackName(name) {
  const lower = name.toLowerCase();
  return lower.endsWith('.json') && !lower.endsWith('.schema.json');
}

function assertInsideBaseDir(targetPath, realBaseDir) {
  const realPath = realpathSync(targetPath);
  const rel = relative(realBaseDir, realPath);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Path escapes base directory: ${targetPath}`);
  }
  return realPath;
}

function assertFileSize(filePath, size, maxFileBytes) {
  if (size > maxFileBytes) {
    throw new Error(
      `Pack file '${filePath}' (${size} bytes) exceeds ${maxFileBytes} bytes limit.`,
    );
  }
}

function readUtf8Bounded(filePath, maxFileBytes) {
  const fd = openSync(filePath, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) {
      throw new Error(`Pack path is not a file: ${filePath}`);
    }
    assertFileSize(filePath, stat.size, maxFileBytes);
    return readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
}

export function parsePublishArgs(args) {
  let dryRun = false;
  const inputs = [];
  for (const arg of args) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      inputs.push(arg);
    }
  }
  return { dryRun, inputs };
}

export function resolvePackFiles(
  inputs,
  { baseDir = process.cwd(), maxFileBytes = MAX_PACK_FILE_BYTES } = {},
) {
  const realBaseDir = realpathSync(baseDir);
  const files = [];
  for (const target of inputs) {
    const candidate = resolve(baseDir, target);
    const stat = statSync(candidate, { throwIfNoEntry: false });
    if (!stat) {
      throw new Error(`Path not found: ${target}`);
    }
    const realTarget = assertInsideBaseDir(candidate, realBaseDir);
    const realStat = statSync(realTarget);
    if (realStat.isDirectory()) {
      for (const entry of readdirSync(realTarget).toSorted()) {
        if (!isJsonPackName(entry)) continue;
        const entryReal = assertInsideBaseDir(
          join(realTarget, entry),
          realBaseDir,
        );
        const entryStat = statSync(entryReal);
        if (!entryStat.isFile()) continue;
        assertFileSize(entryReal, entryStat.size, maxFileBytes);
        files.push(entryReal);
      }
    } else if (realStat.isFile()) {
      const targetLower = target.toLowerCase();
      const realLower = realTarget.toLowerCase();
      if (!targetLower.endsWith('.json') || !realLower.endsWith('.json')) {
        throw new Error(`Pack file must be a .json file: ${target}`);
      }
      if (
        targetLower.endsWith('.schema.json') ||
        realLower.endsWith('.schema.json')
      ) {
        continue;
      }
      assertFileSize(target, realStat.size, maxFileBytes);
      files.push(realTarget);
    } else {
      throw new Error(`Path not found: ${target}`);
    }
  }
  return files;
}

export const ALLOWED_PACK_CATEGORIES = new Set([
  'backend',
  'chinese',
  'database',
  'general',
  'java',
  'math',
  'messaging',
  'realtime',
  'vietnamese',
]);

function normalizeQuestionText(text) {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replaceAll(/\s+/g, ' ');
}

const REDUNDANT_TITLE_PAREN_RE =
  /\(\s*(?:\d+\s*câu|vn|en|tiếng\s+anh|tiếng\s+việt)\s*\)/iu;

export function auditPackCatalog(packs) {
  const errors = [];
  const warnings = [];
  const seenQuestions = new Map();
  const duplicatePairs = new Map();

  for (const { payload } of packs) {
    if (!ALLOWED_PACK_CATEGORIES.has(payload.category)) {
      errors.push(
        `Pack '${payload.id}' uses disallowed category '${payload.category}'. Allowed: ${[...ALLOWED_PACK_CATEGORIES].toSorted().join(', ')}.`,
      );
    }
    if (REDUNDANT_TITLE_PAREN_RE.test(String(payload.title ?? ''))) {
      warnings.push(
        `Pack '${payload.id}' title contains redundant parenthetical metadata: '${payload.title}'. Use question_count/language/tags instead.`,
      );
    }
    for (const q of payload.questions) {
      const key = normalizeQuestionText(q.question);
      if (!key) continue;
      const prev = seenQuestions.get(key);
      if (prev && prev !== payload.id) {
        const pair =
          prev < payload.id
            ? `${prev} <-> ${payload.id}`
            : `${payload.id} <-> ${prev}`;
        duplicatePairs.set(pair, (duplicatePairs.get(pair) ?? 0) + 1);
      } else {
        seenQuestions.set(key, payload.id);
      }
    }
  }

  for (const [pair, count] of [...duplicatePairs.entries()].toSorted((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    warnings.push(`Cross-pack duplicate questions (${count}): ${pair}`);
  }

  return { errors, warnings };
}

export function loadAndValidatePacks(inputs, options = {}) {
  const maxFileBytes = options.maxFileBytes ?? MAX_PACK_FILE_BYTES;
  const files = resolvePackFiles(inputs, options);
  if (files.length === 0) {
    throw new Error('No quiz pack JSON files found.');
  }
  const seen = new Set();
  return files.map((file) => {
    const raw = JSON.parse(readUtf8Bounded(file, maxFileBytes));
    const expectedId = basename(file, '.json');
    const payload = validateQuizPack(raw, {
      expectedId,
      maxBytes: MAX_PACK_BYTES,
    });
    if (seen.has(payload.id)) {
      throw new Error(`Duplicate pack id '${payload.id}'.`);
    }
    seen.add(payload.id);
    return { expectedId, file, payload, raw };
  });
}
