import { expect, test } from '@playwright/test';

import { mockDaemon } from '../fixtures/daemon-mock';

test.describe('Shell navigation & daemon gate', () => {
  test('redirects first-time visitor to /welcome when local daemon is offline', async ({
    page,
  }) => {
    await mockDaemon(page, { mode: 'offline' });

    await page.goto('/browsers/index');

    await expect(page).toHaveURL(/\/welcome/);
  });

  test('boots into local operator mode when daemon is healthy and navigates core views', async ({
    page,
  }) => {
    await mockDaemon(page, { mode: 'online' });

    await page.goto('/dashboard/overview');
    await expect(page).not.toHaveURL(/\/auth\/login/);

    await page.goto('/browsers/index');
    await expect(page.getByText('Alpha Browser')).toBeVisible();

    await page.goto('/tasks/index');
    await expect(page.getByText('Verify baseline browser run')).toBeVisible();

    await page.goto('/actions');
    await expect(page).toHaveURL(/\/actions\/runs/);
    await expect(page.getByRole('heading', { name: 'Actions' })).toBeVisible();
  });
});
