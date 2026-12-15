import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('Browser profile CRUD', () => {
  test('creates and deletes a browser profile via UI', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/browsers/index');
    await expect(page.getByText('Alpha Browser')).toBeVisible();

    await page.getByRole('button', { name: 'New profile' }).click();
    await expect(
      page.getByRole('heading', { name: 'Create browser profile' }),
    ).toBeVisible();

    await page
      .getByPlaceholder('e.g. Shopee Checkout #1')
      .fill('Playwright Test Profile');
    await page.getByRole('button', { name: 'Save' }).click();

    const row = page.locator('tbody tr', {
      hasText: 'Playwright Test Profile',
    });
    await expect(row).toBeVisible();

    await row.getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();

    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(row).toHaveCount(0);
  });
});
