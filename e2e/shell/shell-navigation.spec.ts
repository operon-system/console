import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Shell navigation & local operator boot', () => {
  test('stays inside local operator shell even when gateway starts unreachable', async ({
    page,
  }) => {
    await mockGateway(page, { mode: 'unreachable' });

    await page.goto('/browsers/index');

    await expect(page).not.toHaveURL(/\/welcome|\/auth\/login/);
    await expect(page).toHaveURL(/\/browsers\/index/);
  });

  test('boots into local operator mode when gateway is healthy and navigates core views', async ({
    page,
  }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/chat');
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
