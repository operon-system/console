import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Access Tokens micro-app', () => {
  test('renders /access-tokens/index when gateway is healthy', async ({
    page,
  }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/access-tokens/index');
    await expect(page.getByText('Bearer opn_tok_')).toBeVisible();
  });
});
