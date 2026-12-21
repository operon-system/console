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
