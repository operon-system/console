import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Tasks CRUD', () => {
  test('creates and deletes a task via inspector sheet', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/tasks/index');
    await expect(page.getByText('Verify baseline browser run')).toBeVisible();

    await page.getByRole('button', { name: 'New Task' }).click();
    await page
      .getByPlaceholder('e.g. Harden TLS handshake timeout on edge proxy')
      .fill('E2E Created Task');
    await page.getByRole('button', { name: 'Create Task' }).click();

    const row = page.locator('tbody tr', { hasText: 'E2E Created Task' });
    await expect(row).toBeVisible();

    await row.getByText('E2E Created Task', { exact: true }).click();
    await page.getByRole('button', { name: 'Delete' }).click();

    await expect(row).toHaveCount(0);
  });
});
