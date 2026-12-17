import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isInteractiveTTY,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
} from './lib/cli-report.mjs';

const HELP = 'Usage: node scripts/check-desktop.mjs [-h|--help]';

const parsed = parseCliArgs(process.argv.slice(2), { allowPositionals: false });
if (parsed.help) {
  console.log(HELP);
  process.exit(0);
}

const subsystem = JSON.parse(
  readFileSync(new URL('../subsystem.json', import.meta.url), 'utf8'),
);
const directory = resolve(
  fileURLToPath(new URL('..', import.meta.url)),
  subsystem.path,
);

const startedAt = Date.now();
printHeader('DESKTOP CHECK', 'Rust & Pinned Subsystem');

try {
  for (const executable of ['rustc', 'cargo'])
    execFileSync(executable, ['--version'], { stdio: 'pipe' });
  printStep('OK', 'toolchain', 'rustc + cargo available');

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
  printStep('OK', 'revision', revision.slice(0, 12));

  const changes = execFileSync(
    'git',
    ['-C', directory, 'status', '--porcelain'],
    { encoding: 'utf8' },
  ).trim();
  if (changes)
    throw new Error(
      'Subsystem has local changes. Use a clean checkout for a reproducible desktop build.',
    );
  printStep('OK', 'git-status', 'clean');

  if (isInteractiveTTY()) {
    printOutro(3, 0, Date.now() - startedAt);
  } else {
    console.log(`Desktop prerequisites passed (${revision}).`);
  }
} catch (error) {
  printStep('FAIL', 'desktop', error.message);
  printOutro(0, 1, Date.now() - startedAt);
  process.exitCode = 1;
}
