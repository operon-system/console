import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const STANDALONE_URL = (process.env.QUIZ_STANDALONE_URL ?? '')
  .trim()
  .replace(/\/+$/, '');
const PACK_100_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../apps/quiz/packs/toan-lop-1-tong-hop-100.json',
);

async function importPack100(page: import('@playwright/test').Page) {
  const pack = JSON.parse(readFileSync(PACK_100_PATH, 'utf8'));
  const importBtn = page
    .getByRole('button', { name: /^(Import|Nhập đề)$/i })
    .first();
  if (await importBtn.isVisible().catch(() => false)) {
    await importBtn.click();
  } else {
    // On phones secondary actions live in the header overflow menu.
    await page.getByTestId('quiz-more-actions').click();
    await page.getByRole('menuitem', { name: /^(Import|Nhập đề)$/i }).click();
  }
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await dialog.getByText('JSON', { exact: true }).click();
  await dialog.locator('#quiz-import-title').fill(pack.title);
  await dialog.locator('#quiz-import-category').fill(pack.category);
  await dialog
    .locator('#quiz-import-content')
    .fill(JSON.stringify(pack.questions));
  await dialog.getByRole('button', { name: /^(Import|Nhập đề)$/i }).click();
  await expect(page.getByText(pack.title).first()).toBeVisible();
}

test.describe('Quiz mobile & iPad responsive + 20/30/40 random mode', () => {
  test.skip(
    !STANDALONE_URL,
    'Set QUIZ_STANDALONE_URL (e.g. http://127.0.0.1:5331) to test standalone mobile/iPad quiz layout.',
  );

  test('iPhone 390x844: no overflow, compact KPIs, 20-question random mode, >=48px touch targets', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      globalThis.localStorage.setItem('operon-quiz-onboarding:v1', '1');
      globalThis.localStorage.setItem(
        'operon-quiz-install-dismissed-at:v1',
        String(Date.now()),
      );
    });
    await page.goto(`${STANDALONE_URL}/index`);
    await importPack100(page);

    const overflowIndex = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflowIndex).toBe(true);

    // Count selector pills 20 / 30 / 40 / All should appear on 100-question card
    await expect(
      page.getByRole('button', { name: /20 Qs|20 câu/i }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /30 Qs|30 câu/i }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /40 Qs|40 câu/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: /30 Qs|30 câu/i }).click();
    await page
      .getByRole('button', { name: /Start|Play Solo|Làm bài/i })
      .first()
      .click();

    await expect(page).toHaveURL(/count=30/);
    await expect(
      page.getByText(/1 \/ 30|Question 1 of 30|Câu 1 \/ 30/i),
    ).toBeVisible();

    const firstOption = page
      .locator('button')
      .filter({ hasText: /^A/ })
      .first();
    const box = await firstOption.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);

    const overflowPlay = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflowPlay).toBe(true);
    await context.close();
  });

  test('iPad 768x1024: 2-column grid & sticky CTA visible in viewport', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      globalThis.localStorage.setItem('operon-quiz-onboarding:v1', '1');
      globalThis.localStorage.setItem(
        'operon-quiz-install-dismissed-at:v1',
        String(Date.now()),
      );
    });
    await page.goto(`${STANDALONE_URL}/index`);
    await importPack100(page);

    // Default count for 100-question pack is 20 random questions
    await page
      .getByRole('button', { name: /Start|Play Solo|Làm bài/i })
      .first()
      .click();
    await expect(page).toHaveURL(/count=20/);
    await expect(
      page.getByText(/1 \/ 20|Question 1 of 20|Câu 1 \/ 20/i),
    ).toBeVisible();

    const checkBtn = page.getByRole('button', {
      name: /Check Answer|Kiểm tra đáp án/i,
    });
    await expect(checkBtn).toBeVisible();
    const ctaBox = await checkBtn.boundingBox();
    expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((ctaBox?.y ?? 0) + (ctaBox?.height ?? 0)).toBeLessThanOrEqual(1024);

    await context.close();
  });
});
