import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Workflows micro-app', () => {
  test('renders /workflows/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/workflows/index');
    await expect(page.locator('h2')).toBeVisible();
  });
});
