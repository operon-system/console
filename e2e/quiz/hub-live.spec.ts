import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const LIVE_URL = (
  process.env.QUIZ_HUB_LIVE_URL ??
  (process.env.PLAYWRIGHT_BASE_URL?.startsWith('https://')
    ? process.env.PLAYWRIGHT_BASE_URL
    : '')
)
  .trim()
  .replace(/\/+$/, '');
const PACKS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../apps/quiz/packs',
);

function publishedLocalPacks() {
  return readdirSync(PACKS_DIR)
    .filter((name) => name.endsWith('.json') && !name.endsWith('.schema.json'))
    .map((name) => JSON.parse(readFileSync(join(PACKS_DIR, name), 'utf8')))
    .filter((pack) => pack.published === true);
}

test.describe('Quiz Hub live verification', () => {
  test.skip(
    !LIVE_URL,
    'Set QUIZ_HUB_LIVE_URL (e.g. https://quiz.tuquet.com) to run live hub verification.',
  );

  test('renders published Supabase packs on /hub and installs a sample pack', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const failedApiCalls: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().includes('/rest/v1/quiz_packs') && !res.ok()) {
        failedApiCalls.push(`${res.status()} ${res.url()}`);
      }
    });

    const catalogPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/rest/v1/quiz_packs') &&
        res.request().method() === 'GET',
    );

    await page.addInitScript(() => {
      globalThis.localStorage.setItem('operon-quiz-onboarding:v1', '1');
    });

    await page.goto(`${LIVE_URL}/hub`);
    const catalogRes = await catalogPromise;
    expect(catalogRes.status()).toBe(200);

    const packs = publishedLocalPacks();
    expect(packs.length).toBeGreaterThan(0);
    for (const pack of packs) {
      await expect(
        page.getByText(pack.title, { exact: false }).first(),
      ).toBeVisible();
    }

    const firstInstallBtn = page
      .getByRole('button', { name: /^(Download|Tải về)$/i })
      .first();
    await firstInstallBtn.click();
    await expect(
      page.getByRole('button', { name: /^(Start now|Làm bài ngay)$/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^(Play Solo|Làm bài)$/i }).first(),
    ).toBeVisible();

    expect(failedApiCalls).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
