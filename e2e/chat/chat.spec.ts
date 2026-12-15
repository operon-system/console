import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Chat micro-app', () => {
  test('renders /chat and redirects /dashboard/overview when gateway is healthy', async ({
    page,
  }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/chat');
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.locator('textarea')).toBeVisible();

    await page.goto('/dashboard/overview');
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.locator('textarea')).toBeVisible();
  });
});
