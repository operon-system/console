import { spawnSync } from 'node:child_process';
import { availableParallelism, totalmem } from 'node:os';

const GB = 1024 ** 3;

export function resolveTurboConcurrency(
  taskName,
  { cores = availableParallelism(), totalMemBytes = totalmem(), envValue = process.env.TURBO_CONCURRENCY } = {},
) {
  if (envValue && /^\d+$/.test(envValue.trim())) {
    return envValue.trim();
  }
  if (cores <= 4 || totalMemBytes < 6 * GB) {
    return '1';
  }
  const maxForTask = taskName === 'build' || taskName === 'build:analyze' ? 2 : 4;
  return String(Math.min(maxForTask, Math.max(2, Math.floor(cores / 4))));
}

if (import.meta.url === `file://${process.argv[1]?.replaceAll('\\', '/')}` || process.argv[1]?.endsWith('turbo-exec.mjs')) {
  const [task, ...extra] = process.argv.slice(2);
  if (!task) {
    console.error('Usage: node scripts/turbo-exec.mjs <task> [...turboArgs]');
    process.exit(2);
  }
  const concurrency = resolveTurboConcurrency(task);
  const args = ['exec', 'turbo', 'run', task, `--concurrency=${concurrency}`, ...extra];
  if (process.env.TURBO_AFFECTED === '1' && !extra.includes('--affected')) {
    args.push('--affected');
  }
  const res = spawnSync('pnpm', args, {
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
}
