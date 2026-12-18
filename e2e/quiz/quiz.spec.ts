import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Quiz micro-app', () => {
  test('renders /quiz/index in a fresh browser', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/quiz/index');
    await expect(page.getByText('No practice quizzes yet')).toBeVisible();
  });
});
