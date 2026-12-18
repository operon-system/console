import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Quiz micro-app', () => {
  test('renders /quiz/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });
    await page.route('**/api/v1/quizzes*', async (route) => {
      await route.fulfill({ json: [] });
    });

    await page.goto('/quiz/index');
    await expect(page.getByText('No practice quizzes yet')).toBeVisible();
  });
});
