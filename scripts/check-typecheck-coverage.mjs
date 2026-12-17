import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import {
  isInteractiveTTY,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
  tone,
  withSpinner,
} from './lib/cli-report.mjs';
import { workspacePackages } from './workspace-packages.mjs';

const HELP = 'Usage: node scripts/check-typecheck-coverage.mjs [-h|--help]';

const parsed = parseCliArgs(process.argv.slice(2), { allowPositionals: false });
if (parsed.help) {
  console.log(HELP);
  process.exit(0);
}

const startedAt = Date.now();
printHeader('TYPECHECK COVERAGE', 'Workspace Package Scripts');

const packages = await withSpinner('Scanning workspace packages…', () =>
  workspacePackages(),
);
const missing = packages.filter(
  ({ directory, manifest }) =>
    (existsSync(join(directory, 'src')) ||
      existsSync(join(directory, 'tsconfig.json'))) &&
    !manifest.scripts?.typecheck,
);
const coveredCount = packages.filter(
  ({ manifest }) => manifest.scripts?.typecheck,
).length;

if (missing.length > 0) {
  printStep(
    'FAIL',
    'coverage',
    `${missing.length} source package(s) missing typecheck task`,
  );
  for (const { directory } of missing) {
    console.error(`  - ${relative(process.cwd(), directory)}`);
  }
  printOutro(coveredCount, missing.length, Date.now() - startedAt);
  process.exitCode = 1;
} else {
  if (isInteractiveTTY()) {
    printStep(
      'OK',
      'coverage',
      `${coveredCount} source packages covered ${tone.dim('(100%)')}`,
    );
    printOutro(coveredCount, 0, Date.now() - startedAt);
  } else {
    console.log(
      `Typecheck coverage: ${coveredCount} source packages covered.`,
    );
  }
}
