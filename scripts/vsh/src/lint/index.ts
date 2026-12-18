import type { CAC } from 'cac';

import { availableParallelism } from 'node:os';

import { colors, execa } from '@operon/node-utils';

interface LintCommandOptions {
  /**
   * Format lint problem.
   */
  format?: boolean;
  /**
   * Number of threads for oxfmt and oxlint (default: host cores).
   */
  threads?: number;
}

const LOW_CORE_THRESHOLD = 2;

/**
 * Single command: executable filename + arguments array.
 *
 * execa v10 removed execaCommand; the first argument of execa(file, args?, options?) is
 * the executable filename rather than the full command line, running without shell by default. Using [file, args] arrays
 * avoids shell escaping and ensures consistent cross-platform behavior.
 */
type Command = [file: string, args: string[]];

/** Execute a single command. */
function runCommand([file, args]: Command) {
  return execa(file, args, { stdio: 'inherit' });
}

/** Convert command to human-readable string for failure display. */
function formatCommand([file, args]: Command) {
  return [file, ...args].join(' ');
}

/**
 * Unified lint failure error.
 * Lists all failed commands and displays fix suggestions.
 */
class LintError extends Error {
  constructor(failed: Command[]) {
    super(
      `Lint failed:\n${failed
        .map((command) => `  - ${formatCommand(command)}`)
        .join(
          '\n',
        )}\n\nRun ${colors.cyan('vsh lint --format')} to automatically fix.`,
    );
    this.name = 'LintError';
  }
}

/**
 * Execute all commands serially: one process at a time.
 * Ensures all tool errors are visible (friendlier to low-spec machines).
 */
async function runSerial(commands: Command[]) {
  const failed: Command[] = [];

  for (const command of commands) {
    try {
      await runCommand(command);
    } catch {
      failed.push(command);
    }
  }

  if (failed.length > 0) {
    throw new LintError(failed);
  }
}

/**
 * Execute all commands in parallel: start all processes concurrently.
 * Await all completions then summarize failed commands, consistent with serial output.
 */
async function runParallel(commands: Command[]) {
  const subprocesses = commands.map((command) => runCommand(command));

  const results = await Promise.allSettled(subprocesses);

  // Summarize all failed commands, consistent with serial mode error output
  const failed = commands.filter(
    (_command, index) => results[index]?.status === 'rejected',
  );

  if (failed.length > 0) {
    throw new LintError(failed);
  }
}

async function runLint({ format, threads }: LintCommandOptions) {
  const cpuCores = availableParallelism();
  const threadsArg = `--threads=${threads || cpuCores}`;

  if (format) {
    await runSerial([
      ['oxlint', ['--fix', '--type-aware', threadsArg]],
      ['oxfmt', [threadsArg]],
      ['eslint', ['.', '--cache', '--fix']],
      ['stylelint', ['**/*.{vue,css,less,scss}', '--cache', '--fix']],
    ]);
    return;
  }

  const commands: Command[] = [
    ['oxlint', ['--type-aware', threadsArg]],
    ['oxfmt', ['--check', threadsArg]],
    ['eslint', ['.', '--cache']],
    ['stylelint', ['**/*.{vue,css,less,scss}', '--cache']],
  ];

  // Throttle to serial only on low-core hosts (or see skills/low-ram-vps for <=4GB VPS flags).
  await (cpuCores <= LOW_CORE_THRESHOLD
    ? runSerial(commands)
    : runParallel(commands));
}

function defineLintCommand(cac: CAC) {
  cac
    .command('lint')
    .usage('Batch execute project lint check.')
    .option('--format', 'Format lint problem.')
    .option('--threads <count>', 'Number of threads for oxfmt and oxlint.')
    .action(runLint);
}

export { defineLintCommand, LintError };
