import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Secrets micro-app', () => {
  test('renders /secrets/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/secrets/index');
    await expect(page.getByText('AES-256-GCM')).toBeVisible();
  });
});
