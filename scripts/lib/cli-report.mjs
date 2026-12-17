import path from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export function isInteractiveTTY() {
  return (
    Boolean(process.stdout.isTTY) &&
    !process.env.CI &&
    !process.env.NO_COLOR &&
    process.env.TERM !== 'dumb'
  );
}

const color = (code, s) => (isInteractiveTTY() ? `\u001B[${code}m${s}\u001B[0m` : s);

export const tone = {
  amber: (s) => color('38;2;251;191;36', s),
  badge: (s) => color('1;38;2;15;23;42;48;2;56;189;248', s),
  bold: (s) => color('1', s),
  cyan: (s) => color('38;2;56;189;248', s),
  dim: (s) => color('90', s),
  green: (s) => color('38;2;52;211;153', s),
  red: (s) => color('38;2;248;113;113', s),
};

export function isMain(metaUrl) {
  return (
    Boolean(process.argv[1]) &&
    path.resolve(process.argv[1]) === path.resolve(fileURLToPath(metaUrl))
  );
}

export function formatDuration(ms) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`;
}

export function printHeader(tag, subtitle = '') {
  if (isInteractiveTTY()) {
    const sub = subtitle ? ` ${tone.dim(subtitle)}` : '';
    process.stdout.write(
      `\n${tone.dim('┌')}  ${tone.badge(` CONSOLE ${tag.toUpperCase()} `)}${sub}\n${tone.dim('│')}\n`,
    );
    return;
  }
  console.log(`[${tag.toLowerCase()}]${subtitle ? ` ${subtitle}` : ''}`);
}

const STEP_ICONS = {
  FAIL: () => tone.red('✗'),
  OK: () => tone.green('✓'),
  WARN: () => tone.amber('▲'),
};

export function printStep(status, label, detail = '') {
  const rail = isInteractiveTTY() ? `${tone.dim('│')}  ` : '';
  const icon = (STEP_ICONS[status]?.() ?? tone.cyan('•'));
  const suffix = detail ? ` ${detail}` : '';
  console.log(`${rail}${icon}  ${tone.bold(String(label).padEnd(16))}${suffix}`);
}

export function printOutro(okCount, failCount, totalMs) {
  if (!isInteractiveTTY()) return;
  const parts = [tone.green(`✓ ${okCount} passed`)];
  if (failCount > 0) parts.push(tone.red(`✗ ${failCount} failed`));
  if (typeof totalMs === 'number') parts.push(tone.dim(formatDuration(totalMs)));
  console.log(`${tone.dim('│')}\n${tone.dim('└')}  ${parts.join(tone.dim('  ·  '))}\n`);
}

export async function withSpinner(message, fn, { silent = false } = {}) {
  if (silent || !isInteractiveTTY()) {
    return await fn();
  }
  let idx = 0;
  const startedAt = performance.now();
  const restoreCursor = () => process.stdout.write('\u001B[?25h');
  const render = () => {
    const frame = tone.cyan(FRAMES[idx % FRAMES.length]);
    const elapsed = tone.dim(formatDuration(performance.now() - startedAt));
    process.stdout.write(`\r\u001B[2K${tone.dim('│')}  ${frame}  ${message} ${elapsed}`);
    idx += 1;
  };
  process.stdout.write('\u001B[?25l');
  render();
  const timer = setInterval(render, 70);
  const onSigint = () => {
    clearInterval(timer);
    process.stdout.write('\r\u001B[2K');
    restoreCursor();
    process.exit(130);
  };
  process.once('SIGINT', onSigint);
  try {
    const res = await fn();
    clearInterval(timer);
    process.stdout.write('\r\u001B[2K');
    return res;
  } catch (error) {
    clearInterval(timer);
    process.stdout.write('\r\u001B[2K');
    throw error;
  } finally {
    clearInterval(timer);
    process.removeListener('SIGINT', onSigint);
    restoreCursor();
  }
}

export function parseCliArgs(
  argv,
  { allowPositionals = true, booleanFlags = [], valueFlags = [] } = {},
) {
  const boolSet = new Set(['--help', '-h', ...booleanFlags]);
  const valSet = new Set(valueFlags);
  const flags = new Set();
  const values = {};
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('-') && arg !== '-') {
      const eqIdx = arg.indexOf('=');
      const name = eqIdx > 0 ? arg.slice(0, eqIdx) : arg;
      if (boolSet.has(name) && eqIdx === -1) {
        flags.add(name);
      } else if (valSet.has(name)) {
        const val = eqIdx > 0 ? arg.slice(eqIdx + 1) : argv[i + 1];
        if (!val || (eqIdx === -1 && val.startsWith('-'))) {
          throw new Error(`Missing value for option '${name}'`);
        }
        values[name] = val;
        if (eqIdx === -1) i += 1;
      } else {
        throw new Error(`Unknown option '${name}'`);
      }
    } else {
      if (!allowPositionals) {
        throw new Error(`Unexpected argument '${arg}'`);
      }
      positionals.push(arg);
    }
  }

  return {
    flags,
    help: flags.has('-h') || flags.has('--help'),
    positionals,
    values,
  };
}
