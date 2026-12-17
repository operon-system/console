import { expect, it } from 'vitest';

import { formatDuration, parseCliArgs } from '../lib/cli-report.mjs';
import {
  buildMicroAppFiles,
  normalizeAppNames,
} from '../lib/micro-app-templates.mjs';

it('parseCliArgs handles --flag=value, positionals, missing values, and unknown flags', () => {
  const parsed = parseCliArgs(['--port=4567', '--dry-run', 'my-app'], {
    booleanFlags: ['--dry-run'],
    valueFlags: ['--port'],
  });
  expect(parsed.values['--port']).toBe('4567');
  expect(parsed.flags.has('--dry-run')).toBe(true);
  expect(parsed.positionals).toEqual(['my-app']);

  expect(() => parseCliArgs(['--port'], { valueFlags: ['--port'] })).toThrow(
    "Missing value for option '--port'",
  );
  expect(() =>
    parseCliArgs(['--unknown'], { booleanFlags: ['--dry-run'] }),
  ).toThrow("Unknown option '--unknown'");
});

it('formatDuration renders ms under 1s and seconds at >=1s', () => {
  expect(formatDuration(12.3)).toBe('12ms');
  expect(formatDuration(2500)).toBe('2.50s');
});

it('normalizeAppNames and buildMicroAppFiles produce valid micro-app scaffold entries', () => {
  const names = normalizeAppNames('Billing Reports!');
  expect(names).toEqual({
    camelName: 'billingReports',
    name: 'billing-reports',
    pascalName: 'BillingReports',
    titleName: 'Billing Reports',
  });

  const files = buildMicroAppFiles({ ...names, nextPort: 5330 });
  const fileMap = new Map(files);
  expect(JSON.parse(fileMap.get('package.json')).name).toBe(
    '@operon/billing-reports',
  );
  expect(fileMap.get('vite.config.ts')).toContain('port: 5330');
  expect(fileMap.get('src/manifest.ts')).toContain('billingReportsManifest');
});
