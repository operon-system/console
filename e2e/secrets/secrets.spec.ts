import { expect, test } from '@playwright/test';

import { mockDaemon } from '../fixtures/daemon-mock';

test.describe('Secrets micro-app', () => {
  test('renders /secrets/index when daemon is healthy', async ({ page }) => {
    await mockDaemon(page, { mode: 'reachable' });

    await page.goto('/secrets/index');
    await expect(page.getByText('AES-256-GCM')).toBeVisible();
  });
});
