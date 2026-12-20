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

test('dialog traps only visible controls, connects hints and restores focus', async ({ page }) => {
  await page.goto(`${fixture}?dialog`);
  const trigger = page.getByRole('button', { name: 'Open editor' });
  await trigger.click();
  const editor = page.getByRole('dialog', { name: 'Edit invoice' });
  await expect(editor).toBeFocused();
  await expect(page.getByLabel('Reference')).toHaveAccessibleDescription('Use the customer reference');
  await page.keyboard.press('Tab');
  await expect(editor.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(editor.getByRole('button', { name: 'Save invoice' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('nested dialogs keep the parent open and preserve its scroll lock', async ({ page }) => {
  await page.goto(`${fixture}?dialog`);
  await page.getByRole('button', { name: 'Open editor' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit invoice' });
  await editor.getByRole('button', { name: 'Open payment' }).click();
  await expect(page.getByRole('dialog', { name: 'Record payment' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Record payment' })).toBeHidden();
  await expect(editor).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Open payment' })).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
  await editor.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete test invoice?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Delete test invoice?' })).toBeHidden();
  await expect(editor).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

for (const platform of ['mobile', 'desktop']) {
  test(`${platform} selects its own dialog frame`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(platform => {
      if (platform === 'mobile') Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
      else Object.assign(window, { electronAPI: { isElectron: true } });
    }, platform);
    if (platform === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${fixture}?dialog`);
    await page.getByRole('button', { name: 'Open editor' }).click();
    await expect(page.locator(`.platform-dialog-${platform}`)).toBeVisible();
    const editor = page.getByRole('dialog', { name: 'Edit invoice' });
    if (platform === 'mobile') {
      await expect(editor).toHaveAttribute('data-sheet', 'false');
      const bounds = await editor.boundingBox();
      expect(bounds?.width).toBeCloseTo(390, 0);
      expect(bounds?.height).toBeCloseTo(844, 0);
    }
    await page.screenshot({ path: testInfo.outputPath(`${platform}-dialog.png`), fullPage: true });
    await editor.getByRole('button', { name: 'Open payment' }).click();
    if (platform === 'mobile')
      await expect(page.getByRole('dialog', { name: 'Record payment' })).toHaveAttribute('data-sheet', 'true');
  });
}

test('orders retain their controller, use required dates and open the platform form', async ({ page }) => {
  const order = {
    id: 'order-fixture',
    orderNumber: 'ORD-001',
    customerName: 'Fixture customer',
    orderDate: '2026-12-19',
    requiredDate: '2026-12-31',
    status: 'Pending',
    items: [],
    subtotal: 900,
    gstRate: 0,
    gstAmount: 0,
    total: 900,
  };
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith('/orders/order-fixture') ? order : path.endsWith('/orders') ? [order] : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(`${fixture}?orders`);
  await expect(page.getByRole('columnheader', { name: 'Required by' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Balance', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'New Order', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New Order' });
  await form.getByLabel('Customer Name', { exact: true }).fill('New customer');
  await expect(form.getByRole('button', { name: 'Create Order' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await page.getByRole('button', { name: 'ORD-001 Fixture customer' }).click();
  await expect(page.getByRole('heading', { name: 'ORD-001' })).toBeVisible();
});
