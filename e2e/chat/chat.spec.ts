import { expect, test } from '@playwright/test';

import { mockDaemon } from '../fixtures/daemon-mock';

test.describe('Chat micro-app', () => {
  test('renders /chat and redirects /dashboard/overview when daemon is healthy', async ({
    page,
  }) => {
    await mockDaemon(page, { mode: 'reachable' });

    await page.goto('/chat');
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.locator('textarea')).toBeVisible();

    await page.goto('/dashboard/overview');
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.locator('textarea')).toBeVisible();
  });
});
