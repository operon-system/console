import { expect, test } from '@playwright/test';

import { mockDaemon } from '../fixtures/daemon-mock';

test.describe('Access Tokens micro-app', () => {
  test('renders /access-tokens/index when daemon is healthy', async ({
    page,
  }) => {
    await mockDaemon(page, { mode: 'reachable' });

    await page.goto('/access-tokens/index');
    await expect(page.getByText('Bearer opn_tok_')).toBeVisible();
  });
});
