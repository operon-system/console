import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';

export function resolveTurboConcurrency(
  taskName,
  {
    cores = availableParallelism(),
    envValue = process.env.TURBO_CONCURRENCY,
  } = {},
) {
  if (envValue && /^\d+$/.test(envValue.trim())) {
    return envValue.trim();
  }
  if (taskName === 'build' || taskName === 'build:analyze') {
    return String(Math.max(2, Math.floor(cores / 2)));
  }
  return String(Math.max(4, cores));
}

if (
  import.meta.url === `file://${process.argv[1]?.replaceAll('\\', '/')}` ||
  process.argv[1]?.endsWith('turbo-exec.mjs')
) {
  const [task, ...extra] = process.argv.slice(2);
  if (!task) {
    console.error('Usage: node scripts/turbo-exec.mjs <task> [...turboArgs]');
    process.exit(2);
  }
  const concurrency = resolveTurboConcurrency(task);
  const args = [
    'exec',
    'turbo',
    'run',
    task,
    `--concurrency=${concurrency}`,
    ...extra,
  ];
  if (process.env.TURBO_AFFECTED === '1' && !extra.includes('--affected')) {
    args.push('--affected');
  }
  const res = spawnSync('pnpm', args, {
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
}
