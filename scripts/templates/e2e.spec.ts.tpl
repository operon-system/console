import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('__TITLE_NAME__ micro-app', () => {
  test('renders /__NAME__/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/__NAME__/index');
    await expect(page.locator('h2')).toBeVisible();
  });
});
