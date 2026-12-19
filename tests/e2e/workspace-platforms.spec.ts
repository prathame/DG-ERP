import { test, expect } from '@playwright/test';
const fixture = '/tests/e2e/fixtures/workspace.html';

test('web catalog preserves units, tax display, filters and row actions', async ({ page }, testInfo) => {
  await page.goto(fixture);
  await page.screenshot({ path: testInfo.outputPath('web-catalog.png'), fullPage: true });
  const copper = page.getByRole('row', { name: /Copper fittings/ });
  await expect(copper).toContainText('₹118');
  await expect(copper).toContainText('₹100 (Excl. GST)');
  await expect(copper).toContainText('2 Boxes');
  await copper.getByRole('button', { name: 'Edit Copper fittings' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('edit:p1');
  const columns = page.getByRole('button', { name: 'Choose visible columns' });
  await columns.click();
  await page.getByRole('checkbox', { name: 'price', exact: true }).uncheck();
  await page.keyboard.press('Escape');
  await expect(columns).toBeFocused();
  await expect(page.getByRole('columnheader', { name: 'Price', exact: true })).toHaveCount(0);
  await page.getByLabel('Availability').selectOption('out');
  await expect(copper).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Service kit/ })).toBeVisible();
  await page.getByLabel('Search products').fill('missing');
  await expect(page.getByRole('heading', { name: 'No products to show' })).toBeVisible();
});

test('read-only catalog keeps exports and hides mutations', async ({ page }) => {
  await page.goto(`${fixture}?readonly`);
  await expect(page.getByRole('button', { name: 'Add Product' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Copper fittings' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Change tax inclusion for Copper fittings' })).toBeDisabled();
  await page.getByText('Catalog tools', { exact: true }).click();
  await page.getByRole('button', { name: 'Export CSV' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('export');
  await expect(page.getByRole('button', { name: 'Import CSV' })).toHaveCount(0);
});

test('web settings respects hidden sections and keyboard activation', async ({ page }) => {
  await page.goto(fixture);
  const nav = page.getByRole('navigation', { name: 'Settings sections' });
  await expect(nav.getByRole('button', { name: 'Users' })).toHaveCount(0);
  const company = nav.getByRole('button', { name: 'Company' });
  await company.focus();
  await page.keyboard.press('Enter');
  await expect(company).toHaveAttribute('aria-current', 'page');
});

test('narrow dark workspace contains horizontal scrolling and keeps touch actions usable', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixture}?dark&mobile`);
  await expect(page.getByRole('heading', { name: 'Inventory', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('narrow-dark.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const action = page.getByRole('button', { name: 'New record', exact: true });
  const rect = await action.boundingBox();
  expect(rect?.height).toBeGreaterThanOrEqual(44);
  await action.click();
  await expect(page.getByLabel('Last action')).toHaveText('mobile-create');
});

test('web master directory searches permitted categories and opens the selected workflow', async ({ page }) => {
  await page.goto(`${fixture}?masters`);
  await page.getByLabel('Find a record category').fill('customer');
  await expect(page.getByRole('button', { name: /Products/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Customers.*1 records/ }).click();
  await expect(page.getByLabel('Last action')).toHaveText('customer');
  await page.getByLabel('Find a record category').fill('missing');
  await expect(page.getByRole('heading', { name: 'No matching categories' })).toBeVisible();
});

for (const platform of ['web', 'mobile', 'desktop']) {
  test(`${platform} billing list preserves actions and document selection`, async ({ page }, testInfo) => {
    if (platform === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${fixture}?billing=${platform}`);
    await page.screenshot({ path: testInfo.outputPath(`${platform}-billing.png`), fullPage: true });
    const scope =
      platform === 'desktop' ? page.getByRole('region', { name: 'Selected invoice' }) : page.locator('main');
    await scope.getByRole('button', { name: 'Record Payment', exact: true }).first().click();
    await expect(page.getByLabel('Last action')).toHaveText('action:0');
    if (platform === 'desktop') {
      await page.getByRole('button', { name: 'Hide first document' }).click();
      await expect(scope).toContainText('Second Client');
      await scope.getByRole('button', { name: 'Open invoice' }).click();
      await expect(page.getByLabel('Last action')).toHaveText('open:1');
      await expect(scope.getByRole('button', { name: 'Share document' })).toBeDisabled();
    } else {
      await page.getByText('More actions', { exact: true }).first().click();
      await expect(page.getByRole('button', { name: 'Share document' }).first()).toBeDisabled();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('quotations show validity without presenting an outstanding balance', async ({ page }) => {
  await page.goto(`${fixture}?billing=web&quotation`);
  await expect(page.getByRole('columnheader', { name: 'Valid until' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Balance', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Q-001 First Client/ }).click();
  await expect(page.getByLabel('Last action')).toHaveText('open:0');
});

test('mobile sales keeps entered values when switching between entry and history', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixture}?sales=mobile`);
  await page.getByLabel('Customer name').fill('Walk-in customer');
  await page.getByRole('tab', { name: 'New sale' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'History (2)' })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('Two completed sales');
  await page.keyboard.press('Home');
  await expect(page.getByLabel('Customer name')).toHaveValue('Walk-in customer');
});
