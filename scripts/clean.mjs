import { promises as fs } from 'node:fs';
import { join, normalize, relative } from 'node:path';

import {
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
  tone,
  withSpinner,
} from './lib/cli-report.mjs';

const rootDir = process.cwd();
const CONCURRENCY_LIMIT = 10;
const SKIP_DIRS = new Set(['.DS_Store', '.git', '.idea', '.vscode']);
const HELP =
  'Usage: node scripts/clean.mjs [--del-lock] [--dry-run] [-h|--help]';

async function processItem(currentDir, item, targets, { dryRun, stats }) {
  if (SKIP_DIRS.has(item)) return false;

  const itemPath = normalize(join(currentDir, item));
  if (!targets.includes(item)) return true;

  try {
    if (dryRun) {
      printStep('INFO', 'would-clean', relative(rootDir, itemPath) || itemPath);
    } else {
      await fs.rm(itemPath, { force: true, recursive: true });
    }
    stats.removed += 1;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      stats.errors += 1;
      printStep('FAIL', item, `${currentDir}: ${error.message}`);
    }
  }
  return false;
}

async function cleanTargetsRecursively(
  currentDir,
  targets,
  options,
  depth = 0,
) {
  if (depth > 10) return;

  let dirents;
  try {
    dirents = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (let i = 0; i < dirents.length; i += CONCURRENCY_LIMIT) {
    const batch = dirents.slice(i, i + CONCURRENCY_LIMIT);
    await Promise.allSettled(
      batch.map(async (dirent) => {
        const shouldRecurse = await processItem(
          currentDir,
          dirent.name,
          targets,
          options,
        );
        if (shouldRecurse && dirent.isDirectory()) {
          await cleanTargetsRecursively(
            normalize(join(currentDir, dirent.name)),
            targets,
            options,
            depth + 1,
          );
        }
      }),
    );
  }
}

async function main() {
  const parsed = parseCliArgs(process.argv.slice(2), {
    allowPositionals: false,
    booleanFlags: ['--del-lock', '--dry-run'],
  });
  if (parsed.help) {
    console.log(HELP);
    return 0;
  }

  const dryRun = parsed.flags.has('--dry-run');
  const targets = ['node_modules', 'dist', '.turbo', 'dist.zip'];
  if (parsed.flags.has('--del-lock')) targets.push('pnpm-lock.yaml');

  const startedAt = Date.now();
  const stats = { errors: 0, removed: 0 };
  printHeader(
    'CLEAN',
    `${dryRun ? 'Dry-run · ' : ''}${targets.join(', ')} ${tone.dim(`(${rootDir})`)}`,
  );

  await withSpinner(
    dryRun ? 'Scanning cleanup targets…' : 'Removing build & cache artifacts…',
    () => cleanTargetsRecursively(rootDir, targets, { dryRun, stats }),
    { silent: dryRun },
  );

  printStep(
    stats.errors > 0 ? 'WARN' : 'OK',
    dryRun ? 'dry-run' : 'cleaned',
    `${stats.removed} target(s) ${dryRun ? 'matched' : 'removed'}`,
  );
  printOutro(stats.removed, stats.errors, Date.now() - startedAt);
  return stats.errors > 0 ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`Cleanup error: ${error.message}`);
    process.exit(1);
  });
