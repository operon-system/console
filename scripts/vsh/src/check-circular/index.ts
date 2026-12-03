import type { CAC } from 'cac';

import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

import { execa, getStagedFiles } from '@operon/node-utils';

const require = createRequire(import.meta.url);
const circularScannerCli =
  require.resolve('circular-dependency-scanner/dist/cli.js');

// Default configuration
const DEFAULT_CONFIG = {
  allowedExtensions: ['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx', '.vue'],
  ignoreDirs: [
    'dist',
    '.turbo',
    'output',
    '.cache',
    'scripts',
    'internal',
    'packages/@core/ui-kit/menu-ui/src/',
    'packages/@core/ui-kit/popup-ui/src/',
  ],
  threshold: 0, // Circular dependency threshold
} as const;

// Type definitions
type CircularDependencyResult = string[];

interface CheckCircularConfig {
  allowedExtensions?: string[];
  ignoreDirs?: string[];
  threshold?: number;
}

interface CommandOptions {
  config?: CheckCircularConfig;
  staged: boolean;
  verbose: boolean;
}

// Cache mechanism
const cache = new Map<string, CircularDependencyResult[]>();

async function detectCircularDependencies({
  cwd,
  ignorePattern,
  staged,
}: {
  cwd: string;
  ignorePattern: string;
  staged: boolean;
}): Promise<CircularDependencyResult[]> {
  const tempDir = await mkdtemp(join(tmpdir(), 'vsh-check-circular-'));
  const outputFile = join(tempDir, 'circles.json');

  try {
    const args = [
      circularScannerCli,
      cwd,
      '--exclude-types',
      '--output',
      outputFile,
    ];

    if (staged) {
      args.push('--absolute');
    }

    args.push('--ignore', ignorePattern);

    // The scanner does not write an output file when no cycles exist.
    await execa(process.execPath, args, {
      cwd,
    });

    try {
      await access(outputFile);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return [];
      throw error;
    }
    const output = await readFile(outputFile, 'utf8');
    return JSON.parse(output) as CircularDependencyResult[];
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
}

/**
 * Format circular dependency output
 * @param circles - Circular dependency results
 */
function formatCircles(circles: CircularDependencyResult[]): void {
  if (circles.length === 0) {
    console.log('✅ No circular dependencies found');
    return;
  }

  console.log('⚠️ Circular dependencies found:');
  circles.forEach((circle, index) => {
    console.log(`\nCircular dependency #${index + 1}:`);
    circle.forEach((file) => console.log(`  → ${file}`));
  });
}

/**
 * Inspect circular dependencies across project
 * @param options - Inspection options
 * @param options.staged - Whether to check only staged files
 * @param options.verbose - Whether to display verbose output
 * @param options.config - Custom configuration
 * @returns Promise<void>
 */
async function checkCircular({
  config = {},
  staged,
  verbose,
}: CommandOptions): Promise<void> {
  try {
    // Merge configuration
    const finalConfig = {
      ...DEFAULT_CONFIG,
      ...config,
    };
    if (!Number.isInteger(finalConfig.threshold) || finalConfig.threshold < 0) {
      throw new Error(
        'Circular dependency threshold must be a non-negative integer',
      );
    }

    // Generate ignore pattern
    const ignorePattern = `**/{${finalConfig.ignoreDirs.join(',')}}/**`;

    // Check cache
    const cacheKey = `${staged}-${process.cwd()}-${ignorePattern}`;
    if (cache.has(cacheKey)) {
      const cachedResults = cache.get(cacheKey);
      if (cachedResults && verbose) {
        formatCircles(cachedResults);
      }
      if (cachedResults && cachedResults.length > finalConfig.threshold) {
        throw new Error(
          `${cachedResults.length} circular dependencies exceed threshold ${finalConfig.threshold}`,
        );
      }
      return;
    }

    // Detect circular dependencies
    const results = await detectCircularDependencies({
      cwd: process.cwd(),
      ignorePattern,
      staged,
    });

    if (staged) {
      let files = await getStagedFiles();
      const allowedExtensions = new Set(finalConfig.allowedExtensions);

      // Filter file list
      files = files.filter((file) => allowedExtensions.has(extname(file)));

      const circularFiles: CircularDependencyResult[] = [];

      const stagedPaths = new Set(files.map((file) => resolve(file)));
      circularFiles.push(
        ...results.filter((result) =>
          result.flat().some((file) => stagedPaths.has(resolve(file))),
        ),
      );

      // Update cache
      cache.set(cacheKey, circularFiles);
      if (verbose) {
        formatCircles(circularFiles);
      }
    } else {
      // Update cache
      cache.set(cacheKey, results);
      if (verbose) {
        formatCircles(results);
      }
    }

    const selectedResults = cache.get(cacheKey) ?? [];
    if (selectedResults.length > finalConfig.threshold) {
      throw new Error(
        `${selectedResults.length} circular dependencies exceed threshold ${finalConfig.threshold}`,
      );
    }
  } catch (error) {
    console.error(
      '❌ Error checking circular dependencies:',
      error instanceof Error ? error.message : error,
    );
    throw error;
  }
}

/**
 * Define circular dependency inspection command
 * @param cac - CAC instance
 */
function defineCheckCircularCommand(cac: CAC): void {
  cac
    .command('check-circular')
    .option('--staged', 'Only check staged files')
    .option('--verbose', 'Show detailed information')
    .option('--threshold <number>', 'Threshold for circular dependencies', {
      default: 0,
    })
    .option('--ignore-dirs <dirs>', 'Directories to ignore, comma separated')
    .usage('Analyze project circular dependencies')
    .action(async ({ ignoreDirs, staged, threshold, verbose }) => {
      const config: CheckCircularConfig = {
        threshold: Number(threshold),
        ...(ignoreDirs && { ignoreDirs: ignoreDirs.split(',') }),
      };

      await checkCircular({
        config,
        staged,
        verbose: verbose ?? true,
      });
    });
}

export { checkCircular, type CheckCircularConfig, defineCheckCircularCommand };
