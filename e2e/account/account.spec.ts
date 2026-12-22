import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Account micro-app', () => {
  test('renders /account/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/account/index');
    await expect(page.locator('h1')).toBeVisible();
  });

  test('redirects legacy /profile to /account/index', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/profile');
    await expect(page).toHaveURL(/\/account\/index$/);
    await expect(page.locator('h1')).toBeVisible();
  });
});
