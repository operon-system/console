import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isInteractiveTTY,
  isMain,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
} from './lib/cli-report.mjs';

const HELP = 'Usage: node scripts/check-desktop.mjs [-h|--help]';

/**
 * Verify Rust toolchain, subsystem checkout revision, and clean git status.
 */
export function checkDesktopPrerequisites({
  subsystemPath = new URL('../subsystem.json', import.meta.url),
} = {}) {
  const subsystem = JSON.parse(readFileSync(subsystemPath, 'utf8'));
  const directory = resolve(
    fileURLToPath(new URL('..', import.meta.url)),
    subsystem.path,
  );

  for (const executable of ['rustc', 'cargo'])
    execFileSync(executable, ['--version'], { stdio: 'pipe' });
  if (!existsSync(resolve(directory, 'crates/cli/Cargo.toml')))
    throw new Error(
      `Missing subsystem at ${directory}. Clone ${subsystem.repository} there.`,
    );
  const revision = execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim();
  if (revision !== subsystem.revision)
    throw new Error(
      `Subsystem revision is ${revision}; expected ${subsystem.revision}. Checkout the pinned revision before building.`,
    );
  const changes = execFileSync(
    'git',
    ['-C', directory, 'status', '--porcelain'],
    { encoding: 'utf8' },
  ).trim();
  if (changes)
    throw new Error(
      'Subsystem has local changes. Use a clean checkout for a reproducible desktop build.',
    );

  return { directory, revision };
}

function main() {
  const parsed = parseCliArgs(process.argv.slice(2), {
    allowPositionals: false,
  });
  if (parsed.help) {
    console.log(HELP);
    return 0;
  }

  const startedAt = Date.now();
  printHeader('DESKTOP CHECK', 'Rust & Pinned Subsystem');

  try {
    const { revision } = checkDesktopPrerequisites();
    printStep('OK', 'toolchain', 'rustc + cargo available');
    printStep('OK', 'revision', revision.slice(0, 12));
    printStep('OK', 'git-status', 'clean');

    if (isInteractiveTTY()) {
      printOutro(3, 0, Date.now() - startedAt);
    } else {
      console.log(`Desktop prerequisites passed (${revision}).`);
    }
    return 0;
  } catch (error) {
    printStep('FAIL', 'desktop', error.message);
    printOutro(0, 1, Date.now() - startedAt);
    return 1;
  }
}

if (isMain(import.meta.url)) {
  process.exitCode = main();
}
