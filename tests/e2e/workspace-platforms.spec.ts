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

test('web accounts preserves report controls, export gates and self-contained panels', async ({ page }, testInfo) => {
  await page.goto(`${fixture}?accounts`);
  await expect(page.getByRole('button', { name: 'Export data' })).toBeDisabled();
  await expect(page.getByLabel('From date')).toHaveValue('2026-04-01');
  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('generate:pnl:2:2026');
  await page.screenshot({ path: testInfo.outputPath('web-accounts.png'), fullPage: true });
  await page.getByRole('button', { name: 'GSTR-1', exact: true }).click();
  await expect(page.getByLabel('From date')).toHaveCount(0);
  await page.getByLabel('Month', { exact: true }).selectOption('6');
  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('generate:gst:6:2026');
  await page.getByRole('button', { name: 'Input tax credit', exact: true }).click();
  await expect(page.getByLabel('Month', { exact: true })).toHaveCount(0);
  await page.getByLabel('FY start year').fill('2025');
  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('generate:itc:4:2025');
  await page.getByRole('button', { name: 'Vouchers', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Generate report' })).toHaveCount(0);
  await expect(page.getByText('Voucher workspace')).toBeVisible();
  await page.getByLabel('Find a report').fill('not a report');
  await expect(page.getByText('No matching reports. Try another name.')).toBeVisible();
});

const financeRows = [
  {
    vendorId: 'v1',
    vendorName: 'Aster Supplies',
    vendorPhone: '9999999999',
    totalDistributedValue: 3000,
    totalPaid: 1000,
    balance: 2000,
    unitsDistributed: 3,
    reminder: { enabled: true, days: 15, lastSent: null },
  },
  {
    vendorId: 'v2',
    vendorName: 'Birch Traders',
    vendorPhone: '8888888888',
    totalDistributedValue: 500,
    totalPaid: 0,
    balance: 500,
    unitsDistributed: 1,
    reminder: { enabled: false, days: 15, lastSent: null },
  },
  {
    vendorId: 'v3',
    vendorName: 'Cedar Credit',
    vendorPhone: '',
    totalDistributedValue: 500,
    totalPaid: 700,
    balance: -200,
    unitsDistributed: 1,
    reminder: { enabled: false, days: 15, lastSent: null },
  },
  {
    vendorId: 'v4',
    vendorName: 'Unused Vendor',
    vendorPhone: '',
    totalDistributedValue: 0,
    totalPaid: 0,
    balance: 0,
    unitsDistributed: 0,
    reminder: { enabled: false, days: 15, lastSent: null },
  },
];
const financeDetail = (id: string) => {
  const row = financeRows.find(row => row.vendorId === id)!;
  return {
    ...row,
    vendor: { id, name: row.vendorName, phone: row.vendorPhone },
    payments: row.totalPaid
      ? [
          {
            id: 'p1',
            amount: row.totalPaid,
            paymentDate: '2026-12-01',
            paymentMethod: 'Cash',
            referenceNumber: 'REF-001',
            notes: 'Counter payment',
          },
        ]
      : [],
    distributions: [
      {
        date: '2026-11-30',
        productName: 'Copper fittings',
        quantity: row.unitsDistributed,
        unitPrice: 1000,
        total: row.totalDistributedValue,
      },
    ],
  };
};
async function mockFinance(page: import('@playwright/test').Page) {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const id = path.match(/\/vendor-finance\/(v\d)$/)?.[1];
    const body = id
      ? financeDetail(id)
      : path.endsWith('/vendor-finance/summary')
        ? financeRows
        : path.endsWith('/settings/reminders')
          ? { enabled: true, minDueAmount: 1000, cadenceDays: 15 }
          : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

test('web finance preserves balances, reminder eligibility and detail history', async ({ page }, testInfo) => {
  await mockFinance(page);
  await page.goto(`${fixture}?finance`);
  await expect(page.getByRole('button', { name: 'Remind Birch Traders', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Remind Aster Supplies', exact: true })).toBeEnabled();
  await expect(page.getByRole('row', { name: /Aster Supplies/ })).toContainText('₹2,000 due');
  await expect(page.locator('main > div')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('web-finance.png'), fullPage: true });
  await page.getByRole('button', { name: 'Settled / credit', exact: true }).click();
  await expect(page.getByRole('row', { name: /Cedar Credit/ })).toContainText('₹200 credit');
  await expect(page.getByRole('button', { name: 'Unused Vendor', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Outstanding', exact: true }).click();
  await page.getByLabel('Search vendors').fill('Aster');
  await expect(page.getByRole('button', { name: 'Birch Traders', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Aster Supplies', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Aster Supplies', exact: true })).toBeVisible();
  await expect(page.getByLabel('Payment history table')).toContainText('REF-001');
  await expect(page.getByLabel('Payment history table')).toContainText('Counter payment');
  await expect(page.getByLabel('Distributions table')).toContainText('Copper fittings');
  await page.getByRole('button', { name: 'All vendors' }).click();
  await expect(page.getByLabel('Search vendors')).toHaveValue('Aster');
});

test('late vendor detail cannot replace the selected vendor', async ({ page }) => {
  await mockFinance(page);
  let release!: () => void;
  let started!: () => void;
  const delayed = new Promise<void>(resolve => {
    release = resolve;
  });
  const requested = new Promise<void>(resolve => {
    started = resolve;
  });
  await page.route('**/api/vendor-finance/v1', async route => {
    started();
    await delayed;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(financeDetail('v1')) });
  });
  await page.goto(`${fixture}?finance`);
  await page.getByRole('button', { name: 'Aster Supplies', exact: true }).click();
  await requested;
  await expect(page.getByText('Loading vendor statement…')).toBeVisible();
  await page.getByRole('button', { name: 'All vendors' }).click();
  await page.getByRole('button', { name: 'Birch Traders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Birch Traders', exact: true })).toBeVisible();
  const response = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/vendor-finance/v1'));
  release();
  await response;
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Record Payment — Birch Traders', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aster Supplies', exact: true })).toHaveCount(0);
});

test('desktop quick payment loads the chosen vendor before opening', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { electronAPI: { isElectron: true } }));
  await mockFinance(page);
  await page.goto(`${fixture}?finance`);
  await page
    .getByRole('row', { name: /Birch Traders/ })
    .getByRole('button', { name: '+ Pay', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Record Payment — Birch Traders', exact: true })).toBeVisible();
});

test('vendor self-view contains no admin payment actions', async ({ page }) => {
  await mockFinance(page);
  await page.goto(`${fixture}?finance&vendor`);
  await expect(page.getByRole('heading', { name: 'My finance', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'All vendors' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Record payment', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Import bank statement' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Print statement' })).toBeEnabled();
});

test('narrow dark accounts and finance contain table overflow', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockFinance(page);
  await page.goto(`${fixture}?accounts&dark`);
  await expect(page.getByLabel('Find a report')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto(`${fixture}?finance&dark`);
  await expect(page.getByRole('button', { name: 'Aster Supplies', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('main > div')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('narrow-finance.png'), fullPage: true });
});

test('late payment batches cannot change another vendor allocation', async ({ page }) => {
  await mockFinance(page);
  let release!: () => void;
  let started!: () => void;
  const delayed = new Promise<void>(resolve => {
    release = resolve;
  });
  const requested = new Promise<void>(resolve => {
    started = resolve;
  });
  await page.route('**/api/distribution/batches?**', async route => {
    const vendor = new URL(route.request().url()).searchParams.get('vendorId');
    if (vendor === 'v1') {
      started();
      await delayed;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          batchId: vendor + '-batch',
          distributionDate: '2026-12-01',
          billValue: 500,
          balanceRemaining: 500,
          productNames: [vendor === 'v1' ? 'Old vendor goods' : 'Current vendor goods'],
        },
      ]),
    });
  });
  await page.goto(`${fixture}?finance`);
  await page.getByRole('button', { name: 'Record payment for Aster Supplies', exact: true }).click();
  await requested;
  await expect(page.getByRole('heading', { name: 'Record Payment — Aster Supplies', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'All vendors', exact: true }).click();
  await page.getByRole('button', { name: 'Record payment for Birch Traders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Record Payment — Birch Traders', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: /Current vendor goods/ })).toHaveCount(1);
  const response = page.waitForResponse(
    r =>
      new URL(r.url()).pathname.endsWith('/distribution/batches') &&
      new URL(r.url()).searchParams.get('vendorId') === 'v1',
  );
  release();
  await (await response).finished();
  await page.getByRole('combobox', { name: 'Apply payment', exact: true }).selectOption('v2-batch');
  await expect(page.getByRole('option', { name: /Current vendor goods/ })).toHaveCount(1);
  await expect(page.getByRole('option', { name: /Old vendor goods/ })).toHaveCount(0);
});

test('finance payment dialog preserves payload and cannot dismiss while saving', async ({ page }, testInfo) => {
  await mockFinance(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => {
    release = resolve;
  });
  let payload: Record<string, unknown> | undefined;
  await page.route('**/api/vendor-finance/v1/payments', async route => {
    payload = route.request().postDataJSON();
    await pending;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'fixture-payment', amount: 250 }),
    });
  });
  await page.goto(`${fixture}?finance`);
  await page.getByRole('button', { name: 'Record payment for Aster Supplies', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Record Payment — Aster Supplies', exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator('.platform-dialog-web')).toBeVisible();
  await dialog.getByLabel('Amount (₹)', { exact: true }).fill('250');
  await dialog.getByLabel('Payment date', { exact: true }).fill('2026-12-20');
  await dialog.getByLabel('Payment method', { exact: true }).selectOption('Bank Transfer');
  await dialog.getByLabel('Reference / Transaction ID').fill('TEST-250');
  await dialog.getByLabel('Notes', { exact: true }).fill('Fixture payment');
  await expect(page.locator('.platform-dialog-web')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('finance-payment-web.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Record Payment', exact: true }).click();
  await expect.poll(() => payload?.amount).toBe(250);
  expect(payload).toMatchObject({
    paymentDate: '2026-12-20',
    paymentMethod: 'Bank Transfer',
    referenceNumber: 'TEST-250',
    notes: 'Fixture payment',
  });
  expect(payload).not.toHaveProperty('batchId');
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  await page.keyboard.press('Tab');
  await expect(dialog).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toBeHidden();
});

test('finance payment failure keeps the entered draft available for correction', async ({ page }) => {
  await mockFinance(page);
  await page.route('**/api/vendor-finance/v1/payments', route =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Fixture payment rejected' }),
    }),
  );
  await page.goto(`${fixture}?finance`);
  await page.getByRole('button', { name: 'Record payment for Aster Supplies', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Record Payment — Aster Supplies', exact: true });
  await dialog.getByLabel('Amount (₹)', { exact: true }).fill('100');
  const response = page.waitForResponse(r => r.url().endsWith('/vendor-finance/v1/payments'));
  await dialog.getByRole('button', { name: 'Record Payment', exact: true }).click();
  await response;
  await expect(dialog.getByRole('button', { name: 'Record Payment', exact: true })).toBeEnabled();
  await expect(dialog.getByLabel('Amount (₹)', { exact: true })).toHaveValue('100');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('reminder schedule validates days and saves without sending a reminder', async ({ page }) => {
  await mockFinance(page);
  const writes: unknown[] = [];
  await page.route('**/api/vendor-finance/v1/reminder', async route => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ enabled: true, days: 7, lastSent: null }),
    });
  });
  await page.goto(`${fixture}?finance`);
  const trigger = page.getByRole('button', { name: 'Reminder schedule for Aster Supplies' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Reminder — Aster Supplies' });
  await expect(dialog.getByRole('switch', { name: 'Enable auto-reminder' })).toBeChecked();
  await dialog.getByLabel('Send reminder every (days)').fill('0');
  await dialog.getByRole('button', { name: 'Save schedule' }).click();
  expect(writes).toHaveLength(0);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Send reminder every (days)').fill('7');
  await dialog.getByRole('button', { name: 'Save schedule' }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([{ enabled: true, reminderDays: 7 }]);
  await expect(trigger).toBeFocused();
});

const bankReview = {
  matched: [
    {
      txIdx: 0,
      date: '2026-12-20',
      description: 'Aster fixture receipt',
      amount: 500,
      reference: 'BANK-TEST',
      vendorId: 'v1',
      vendorName: 'Aster Supplies',
      matchedBy: 'name',
      suggestedBatches: [
        { batchId: 'batch-one', date: '2026-12-01', balance: 300, applyAmount: 300 },
        { batchId: 'batch-two', date: '2026-12-02', balance: 200, applyAmount: 200 },
      ],
    },
  ],
  unmatched: [{ txIdx: 1, date: '2026-12-20', description: 'Unmatched receipt', amount: 75 }],
  totalAmount: 500,
};
const bankFile = {
  name: 'fixture.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    'Date,Description,Credit,Reference\n2026-12-20,Aster fixture receipt,500,BANK-TEST\n2026-12-20,Unmatched receipt,75,OTHER\n',
  ),
};

test('bank review preserves batch allocation and excludes unmatched transactions', async ({ page }, testInfo) => {
  await mockFinance(page);
  await page.route('**/api/vendor-finance/bank-statement/preview', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bankReview) }),
  );
  let applied: unknown;
  await page.route('**/api/vendor-finance/bank-statement/apply', async route => {
    applied = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ applied: 2 }) });
  });
  await page.goto(`${fixture}?finance`);
  await page.getByLabel('Bank statement file').setInputFiles(bankFile);
  const dialog = page.getByRole('dialog', { name: 'Bank Statement Preview', exact: true });
  await expect(dialog.getByRole('region', { name: 'Matched transactions', exact: true })).toContainText('₹300');
  await expect(dialog.getByRole('region', { name: 'Unmatched transactions', exact: true })).toContainText(
    'Unmatched receipt',
  );
  await expect(page.locator('.platform-dialog-web')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('finance-bank-web.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Apply 1 Payments (₹500)', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(applied).toEqual({
    payments: [
      {
        vendorId: 'v1',
        amount: 300,
        date: '2026-12-20',
        reference: 'BANK-TEST',
        batchId: 'batch-one',
        note: 'Bank: Aster fixture receipt',
      },
      {
        vendorId: 'v1',
        amount: 200,
        date: '2026-12-20',
        reference: 'BANK-TEST',
        batchId: 'batch-two',
        note: 'Bank: Aster fixture receipt',
      },
    ],
  });
});

test('unmatched bank review offers no apply action and restores the ledger', async ({ page }) => {
  await mockFinance(page);
  await page.route('**/api/vendor-finance/bank-statement/preview', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...bankReview, matched: [], totalAmount: 0 }),
    }),
  );
  await page.goto(`${fixture}?finance`);
  await page.getByLabel('Bank statement file').setInputFiles(bankFile);
  const dialog = page.getByRole('dialog', { name: 'Bank Statement Preview', exact: true });
  await expect(dialog.getByText('No transactions matched any vendor')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Apply / })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Vendor finance', exact: true })).toBeVisible();
});

test('native mobile payment uses full-screen editor and touch allocation choices', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  await mockFinance(page);
  await page.route('**/api/distribution/batches?**', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          batchId: 'mobile-batch',
          distributionDate: '2026-12-01',
          billValue: 500,
          balanceRemaining: 500,
          productNames: ['Copper fittings'],
        },
      ]),
    }),
  );
  await page.goto(`${fixture}?finance`);
  await page.getByRole('button', { name: 'PAY', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Record Payment — Aster Supplies', exact: true });
  await expect(page.locator('.platform-dialog-mobile')).toBeVisible();
  await expect(dialog).toHaveAttribute('data-sheet', 'false');
  await dialog.getByRole('radio', { name: /Copper fittings/ }).check();
  await expect(dialog.getByLabel('Amount (₹)', { exact: true })).toHaveValue('500');
  await expect(dialog.getByRole('button', { name: 'Record Payment', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('finance-payment-mobile.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('books voucher creation retries refresh without posting twice', async ({ page }) => {
  let posts = 0;
  let releasePost!: () => void;
  const held = new Promise<void>(resolve => {
    releasePost = resolve;
  });
  await page.route('**/api/books/ledgers', route => route.fulfill({ json: [] }));
  await page.route('**/api/books/vouchers', async route => {
    expect(route.request().method()).toBe('POST');
    posts++;
    expect(route.request().postDataJSON()).toMatchObject({ voucherType: 'receipt', amount: 125 });
    await held;
    await route.fulfill({ json: { id: 'test-voucher' } });
  });
  await page.goto('/tests/e2e/fixtures/vouchers.html');
  await page.getByLabel('Amount', { exact: true }).fill('125');
  await page.getByRole('button', { name: 'Save voucher', exact: true }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'New voucher' })).toBeVisible();
  releasePost();
  await expect(page.getByRole('alert')).toContainText('Voucher saved');
  await page.getByRole('button', { name: 'Refresh and close' }).click();
  await expect(page.getByText('Fixture closed')).toBeVisible();
  expect(posts).toBe(1);
});

test('books voucher delete retries refresh without deleting twice', async ({ page }) => {
  let deletes = 0;
  await page.route('**/api/books/vouchers/test-voucher', route => {
    if (route.request().method() === 'DELETE') {
      deletes++;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json: {
        id: 'test-voucher',
        voucherType: 'receipt',
        voucherDate: '2026-04-01',
        voucherNumber: 'TEST-1',
        amount: 125,
        editableBody: false,
        entries: [],
        items: [],
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/vouchers.html?detail');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete voucher', exact: true });
  await confirmation.getByRole('button', { name: 'Delete voucher', exact: true }).click();
  await expect(confirmation.getByRole('alert')).toContainText('Voucher deleted');
  await confirmation.getByRole('button', { name: 'Retry refresh' }).click();
  await expect(page.getByText('Fixture closed')).toBeVisible();
  expect(deletes).toBe(1);
});

test('books voucher desk retries refresh and preserves next-entry focus', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/books/ledgers', route =>
    route.fulfill({
      json: [
        { id: 'cash', name: 'Test cash', ledgerType: 'CS' },
        { id: 'bank', name: 'Test bank', ledgerType: 'BK' },
      ],
    }),
  );
  await page.route('**/api/books/products', route => route.fulfill({ json: [] }));
  await page.route('**/api/books/vouchers', route => {
    posts++;
    expect(route.request().postDataJSON()).toMatchObject({
      voucherType: 'contra',
      partyLedgerId: 'bank',
      contraLedgerId: 'cash',
      amount: 125,
    });
    return route.fulfill({ json: { id: 'test-voucher' } });
  });
  await page.goto('/tests/e2e/fixtures/vouchers.html?desk');
  await page.getByRole('button', { name: 'Contra', exact: true }).click();
  const amount = page.getByLabel('Amount', { exact: true });
  await amount.fill('125');
  await page.getByRole('button', { name: 'Save & next' }).click();
  await expect(page.getByRole('alert')).toContainText('Voucher saved');
  await page.getByRole('button', { name: 'Retry refresh' }).click();
  await expect(page.getByRole('button', { name: 'Save & next' })).toBeEnabled();
  await expect(amount).toHaveValue('');
  await expect(amount).toBeFocused();
  expect(posts).toBe(1);
});

test('books voucher workspace keeps the desk mounted during refresh', async ({ page }) => {
  let loads = 0;
  await page.route('**/api/books/summary', route =>
    route.fulfill({ json: { ledgers: 2, products: 0, vouchers: 0, recentImports: [] } }),
  );
  await page.route('**/api/books/ledgers', route =>
    route.fulfill({
      json: [
        { id: 'cash', name: 'Test cash', ledgerType: 'CS' },
        { id: 'bank', name: 'Test bank', ledgerType: 'BK' },
      ],
    }),
  );
  await page.route('**/api/books/products', route => route.fulfill({ json: [] }));
  await page.route('**/api/books/vouchers', route => {
    if (route.request().method() === 'GET') {
      loads++;
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: { id: 'test-voucher' } });
  });
  await page.goto('/tests/e2e/fixtures/vouchers.html?workspace');
  await page.getByRole('button', { name: 'Contra', exact: true }).click();
  await page.getByLabel('Amount', { exact: true }).fill('125');
  await page.getByRole('button', { name: 'Save & next' }).click();
  await expect.poll(() => loads).toBeGreaterThan(1);
  await expect(page.getByRole('button', { name: 'Contra', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('');
  await expect(page.getByRole('status').filter({ hasText: 'Contra ₹125' })).toBeVisible();
});

const testFinancialYear = {
  id: 'test-year',
  code: 'YR25',
  label: 'FY 2025-26',
  startDate: '2025-04-01',
  endDate: '2026-03-31',
  isActive: true,
  createdAt: '',
};

test('books year controls recover from close refresh failure without closing twice', async ({ page }) => {
  let closes = 0;
  let releaseClose!: () => void;
  const held = new Promise<void>(resolve => {
    releaseClose = resolve;
  });
  await page.route('**/api/books/financial-years', route =>
    route.fulfill({ json: [{ ...testFinancialYear, isActive: closes === 0 }] }),
  );
  await page.route('**/api/books/financial-years/test-year/close', async route => {
    expect(route.request().method()).toBe('POST');
    closes++;
    await held;
    await route.fulfill({ json: { closed: true, netProfit: 50, ledgersUpdated: 2 } });
  });
  await page.goto('/tests/e2e/fixtures/book-years.html?failrefresh');
  await page.getByRole('button', { name: 'Close year FY 2025-26' }).click();
  const dialog = page.getByRole('dialog', { name: 'Close FY 2025-26' });
  await expect(dialog).toContainText('This cannot be undone');
  await dialog.getByRole('button', { name: 'Close financial year' }).click();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  releaseClose();
  await expect(page.getByRole('alert')).toContainText('The change was saved');
  await expect(page.getByRole('button', { name: 'Add financial year' })).toBeDisabled();
  await page.getByRole('button', { name: 'Retry refresh' }).click();
  await expect(page.getByText('Currently locked through 2026-03-31')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Closed', exact: true })).toBeVisible();
  expect(closes).toBe(1);
});

test('books year controls preserve read-only access with mobile year cards', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/books/financial-years', route => route.fulfill({ json: [testFinancialYear] }));
  await page.goto('/tests/e2e/fixtures/book-years.html?readonly&mobile');
  await expect(page.getByText('FY 2025-26', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Books closed through 2025-03-31' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Add financial year|Close year|Save lock|Unlock/ })).toHaveCount(0);
  await expect(page.locator('.report-ledger-cards')).toBeVisible();
});

test('books year controls lock date stays fixed while saving and unlock sends null', async ({ page }) => {
  let releaseSave!: () => void;
  const held = new Promise<void>(resolve => {
    releaseSave = resolve;
  });
  const payloads: unknown[] = [];
  await page.route('**/api/books/financial-years', route => route.fulfill({ json: [] }));
  await page.route('**/api/books/period-lock', async route => {
    const body = route.request().postDataJSON();
    payloads.push(body);
    if (payloads.length === 1) await held;
    await route.fulfill({ json: body });
  });
  await page.goto('/tests/e2e/fixtures/book-years.html');
  const date = page.getByLabel('Locked through');
  await date.fill('2026-03-31');
  await expect(page.getByText('Currently locked through 2025-03-31')).toBeVisible();
  await page.getByRole('button', { name: 'Save lock' }).click();
  await expect(date).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Unlock' })).toBeDisabled();
  releaseSave();
  await expect(page.getByText('Currently locked through 2026-03-31')).toBeVisible();
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('No period lock is applied.')).toBeVisible();
  expect(payloads).toEqual([{ lockDate: '2026-03-31' }, { lockDate: null }]);
});

test('books year controls validate dates and preserve create payload', async ({ page }) => {
  let creates = 0;
  await page.route('**/api/books/financial-years', route => {
    if (route.request().method() === 'POST') {
      creates++;
      expect(route.request().postDataJSON()).toEqual({ startDate: '2026-04-01', endDate: '2027-03-31' });
      return route.fulfill({ json: { id: 'new-year' } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/book-years.html');
  await page.getByRole('button', { name: 'Add financial year' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add financial year' });
  await dialog.getByLabel('Start date').fill('2026-04-01');
  await dialog.getByLabel('End date').fill('2026-04-01');
  await dialog.getByRole('button', { name: 'Create year' }).click();
  await expect(page.getByText('End date must be after start date')).toBeVisible();
  expect(creates).toBe(0);
  await dialog.getByLabel('End date').fill('2027-03-31');
  await dialog.getByRole('button', { name: 'Create year' }).click();
  await expect(dialog).toHaveCount(0);
  expect(creates).toBe(1);
});

test('books operational registers block stale collections after a paid bill refresh fails', async ({ page }) => {
  let payments = 0;
  let failRefresh = false;
  let releasePayment!: () => void;
  const held = new Promise<void>(resolve => {
    releasePayment = resolve;
  });
  await page.route('**/api/invoice-finance/summary*', route =>
    route.fulfill({
      json: payments
        ? []
        : [
            {
              partyKey: 'customer:test',
              clientName: 'Test party',
              billDue: 100,
              balance: 100,
              advanceBalance: 0,
              invoiceCount: 1,
            },
          ],
    }),
  );
  await page.route('**/api/invoice-finance/open-bills*', route =>
    failRefresh
      ? route.fulfill({ status: 400, json: { error: 'Synthetic balance refresh failure' } })
      : route.fulfill({
          json: payments
            ? []
            : [
                {
                  partyKey: 'customer:test',
                  clientName: 'Test party',
                  invoiceId: 'test-bill',
                  invoiceNumber: 'TEST-1',
                  invoiceDate: '2026-04-01',
                  dueDate: '2026-04-30',
                  balance: 100,
                  grandTotal: 125,
                  paid: 25,
                },
              ],
        }),
  );
  await page.route('**/api/invoice-finance/payments', async route => {
    payments++;
    expect(route.request().postDataJSON()).toMatchObject({
      invoiceId: 'test-bill',
      amount: 100,
      paymentDate: '2026-05-01',
      paymentMethod: 'UPI',
      referenceNumber: 'TEST-REF',
      notes: 'Bill-wise payment (Books)',
    });
    await held;
    failRefresh = true;
    await route.fulfill({ json: { id: 'test-payment' } });
  });
  await page.goto('/tests/e2e/fixtures/book-registers.html');
  await page.getByRole('button', { name: 'Open bills for Test party' }).click();
  await page.getByRole('button', { name: 'Collect payment for TEST-1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Collect — TEST-1' });
  await dialog.getByLabel('Date', { exact: true }).fill('2026-05-01');
  await dialog.getByLabel('Method').selectOption('UPI');
  await dialog.getByLabel('Reference').fill(' TEST-REF ');
  await dialog.getByRole('button', { name: 'Save payment' }).click();
  await expect(dialog.getByLabel('Amount')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  releasePayment();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic balance refresh failure');
  await expect(page.getByRole('button', { name: 'Collect (FIFO)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Collect payment for TEST-1' })).toHaveCount(0);
  failRefresh = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByText('No party outstanding.')).toBeVisible();
  expect(payments).toBe(1);
});

test('books operational registers preserve purchase return taxes and voucher links', async ({ page }) => {
  await page.route('**/api/books/purchase-register*', route =>
    route.fulfill({
      json: {
        kind: 'purchase',
        rows: [
          {
            voucherId: 'return-1',
            date: '2026-04-02',
            voucherNumber: 'RETURN-1',
            voucherType: 'purchase_return',
            partyName: 'Test supplier',
            amount: -118,
            taxable: -100,
            cgst: -9,
            sgst: -9,
            igst: 0,
            narration: 'Returned items',
          },
        ],
        totals: { count: 1, amount: -118, taxable: -100, cgst: -9, sgst: -9, igst: 0 },
      },
    }),
  );
  await page.goto('/tests/e2e/fixtures/book-registers.html?panel=trade');
  await expect(page.getByRole('columnheader', { name: 'CGST' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'RETURN-1' });
  await expect(row).toContainText('-118.00');
  await expect(row).toContainText('-100.00');
  await expect(row).toContainText('Return');
  await page.getByRole('button', { name: 'Open voucher RETURN-1' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('return-1');
});

test('books operational registers retain note ordering and accessible detail actions', async ({ page }) => {
  await page.route('**/api/books/vouchers?type=*', route => {
    const credit = route.request().url().includes('type=credit_note');
    return route.fulfill({
      json: [
        {
          id: credit ? 'cn' : 'dn',
          voucherType: credit ? 'credit_note' : 'debit_note',
          voucherDate: credit ? '2026-04-01' : '2026-04-02',
          voucherNumber: credit ? 'CN-1' : 'DN-1',
          amount: credit ? 10 : 20,
          partyName: 'Test party',
          contraName: 'Sales',
          narration: 'Synthetic note',
        },
      ],
    });
  });
  await page.goto('/tests/e2e/fixtures/book-registers.html?panel=notes');
  await expect(page.getByRole('row').nth(1)).toContainText('DN-1');
  await expect(page.getByRole('row').last()).toContainText('30.00');
  await page.getByRole('button', { name: 'Open Credit note CN-1' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('cn');
});

test('books operational registers keep daily counts and navigation', async ({ page }) => {
  await page.route('**/api/books/daily-status*', route =>
    route.fulfill({
      json: {
        date: '2026-04-01',
        voucherCount: 2,
        dayBookLines: 4,
        receipts: 125,
        payments: 0,
        sales: 0,
        purchases: 0,
        openPdcCount: 1,
        cashBalance: null,
        bankBalance: 125,
        byType: [{ voucherType: 'receipt', count: 2, amount: 125 }],
      },
    }),
  );
  await page.goto('/tests/e2e/fixtures/book-registers.html?panel=daily');
  const row = page.getByRole('row').filter({ hasText: 'RECEIPT' });
  await expect(row.getByRole('cell').nth(1)).toHaveText('2');
  await expect(row.getByRole('cell').nth(2)).toHaveText('125.00');
  await page.getByRole('button', { name: /1 open PDC cheque/ }).click();
  await expect(page.getByLabel('Last action')).toHaveText('pdc');
});

test('books funds retain empty balances and reset account when switching kind', async ({ page }) => {
  const bankQueries: string[] = [];
  await page.route('**/api/books/*-book?*', route => {
    const bank = route.request().url().includes('/bank-book');
    const id = bank ? 'bank' : 'cash';
    if (bank) bankQueries.push(route.request().url());
    return route.fulfill({
      json: {
        kind: id,
        accounts: [{ id, name: `Test ${id}` }],
        ledger: { id, name: `Test ${id}` },
        opening: { balance: 100, balanceLabel: '100 Dr' },
        closing: { balance: 100, balanceLabel: '100 Dr' },
        lines: [],
        totals: { debit: 0, credit: 0 },
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/book-funds.html?fund');
  await expect(page.getByRole('row').filter({ hasText: 'Opening balance' })).toContainText('100 Dr');
  await expect(page.getByRole('row').filter({ hasText: 'Period total' })).toContainText('100 Dr');
  await page.getByRole('button', { name: 'Switch to bank' }).click();
  await expect(page.getByRole('heading', { name: 'Test bank' })).toBeVisible();
  expect(bankQueries.length).toBeGreaterThan(0);
  expect(bankQueries.every(url => !url.includes('ledgerId=cash'))).toBe(true);
});

test('books funds quick entry freezes posting and retries only refresh', async ({ page }) => {
  let posts = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/books/ledgers', route =>
    route.fulfill({
      json: [
        { id: 'cash', name: 'Test cash', ledgerType: 'CS' },
        { id: 'party', name: 'Test party', ledgerType: 'PR' },
      ],
    }),
  );
  await page.route('**/api/books/vouchers', async route => {
    posts++;
    expect(route.request().postDataJSON()).toMatchObject({
      voucherType: 'receipt',
      partyLedgerId: 'party',
      contraLedgerId: 'cash',
      amount: 125,
    });
    await held;
    await route.fulfill({ json: { id: 'test-voucher' } });
  });
  await page.goto('/tests/e2e/fixtures/book-funds.html?quick');
  await page.getByLabel('Received from').click();
  await page.getByText('Test party', { exact: true }).click();
  await page.getByLabel('Amount', { exact: true }).fill('125');
  await page.getByRole('button', { name: 'Save & next' }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Quick cash entry' })).toBeVisible();
  release();
  await expect(page.getByRole('alert')).toContainText('Entry saved');
  await page.getByRole('button', { name: 'Retry refresh' }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Amount', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Received from')).toContainText('Test party');
  expect(posts).toBe(1);
});

test('books funds reconciliation preserves drafts and locks account during marks', async ({ page }) => {
  let cleared = false;
  let statement = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  const response = () => ({
    accounts: [
      { id: 'bank', name: 'Test bank' },
      { id: 'other', name: 'Other bank' },
    ],
    ledger: { id: 'bank', name: 'Test bank' },
    asOf: '2026-04-01',
    statementBalance: statement,
    booksBalance: 100,
    booksBalanceLabel: '100 Dr',
    unclearedDeposits: cleared ? 0 : 100,
    unclearedCheques: 0,
    adjustedBalance: cleared ? 100 : 0,
    difference: statement - (cleared ? 100 : 0),
    balanced: statement === (cleared ? 100 : 0),
    lines: [
      {
        entryId: 'entry',
        voucherId: 'voucher',
        date: '2026-04-01',
        voucherNumber: 'BANK-1',
        voucherType: 'receipt',
        particulars: 'Test party',
        debit: 100,
        credit: 0,
        balance: 100,
        balanceLabel: '100 Dr',
        cleared,
      },
    ],
  });
  await page.route('**/api/books/bank-reconciliation?*', route => route.fulfill({ json: response() }));
  await page.route('**/api/books/bank-reconciliation/mark', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ ledgerId: 'bank', entryIds: ['entry'], reconciled: true });
    await held;
    cleared = true;
    await route.fulfill({ json: { ok: true } });
  });
  await page.route('**/api/books/bank-reconciliation/statement', route => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toMatchObject({ ledgerId: 'bank', statementBalance: -20 });
    statement = -20;
    return route.fulfill({ json: response() });
  });
  await page.goto('/tests/e2e/fixtures/book-funds.html');
  await page.getByRole('spinbutton', { name: 'Statement balance', exact: true }).fill('999');
  await page.getByRole('checkbox', { name: 'Mark cleared BANK-1, Test party' }).click();
  await expect(page.getByRole('combobox', { name: 'Bank', exact: true })).toBeDisabled();
  await expect(page.getByLabel('As of')).toBeDisabled();
  release();
  await expect(page.getByRole('checkbox', { name: 'Mark uncleared BANK-1, Test party' })).toBeChecked();
  await expect(page.getByRole('spinbutton', { name: 'Statement balance', exact: true })).toHaveValue('999');
  await page.getByRole('spinbutton', { name: 'Statement balance', exact: true }).fill('-20');
  await page.getByRole('button', { name: 'Save statement balance' }).click();
  await expect(page.getByText('-120.00 · not balanced')).toBeVisible();
  await page.getByRole('combobox', { name: 'Show', exact: true }).selectOption('uncleared');
  await expect(page.getByText(/No uncleared entries up to/)).toBeVisible();
});

test('books PDC import guards realisation and retries failed register refresh without reposting', async ({ page }) => {
  let posts = 0;
  let failRefresh = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/books/vouchers?*', route =>
    failRefresh
      ? route.fulfill({ status: 500, json: { error: 'Synthetic register failure' } })
      : route.fulfill({
          json: posts
            ? []
            : [
                {
                  id: 'pdc',
                  voucherType: 'pdc_receipt',
                  voucherDate: '2026-04-01',
                  maturityDate: '2026-05-01',
                  partyName: 'Test party',
                  amount: 125,
                  instrumentRef: 'CH-1',
                  memoStatus: 'open',
                },
              ],
        }),
  );
  await page.route('**/api/books/vouchers/pdc/realise', async route => {
    posts += 1;
    expect(route.request().postDataJSON()).toEqual({});
    await held;
    failRefresh = true;
    await route.fulfill({ json: { realisedId: 'posted' } });
  });
  await page.goto('/tests/e2e/fixtures/book-pdc-import.html');
  await page.getByRole('button', { name: 'Realise', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  release();
  await expect(page.getByRole('alert')).toContainText('Synthetic register failure');
  await expect(page.getByLabel('Last action')).toHaveText('posted');
  failRefresh = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByText('No PDC vouchers in this filter')).toBeVisible();
  expect(posts).toBe(1);
});

test('books PDC import creates a memorandum with locked pending fields and original payload', async ({ page }) => {
  let posts = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/books/vouchers?*', route => route.fulfill({ json: [] }));
  await page.route('**/api/books/ledgers', route =>
    route.fulfill({
      json: [
        { id: 'party', name: 'Test party' },
        { id: 'bank', name: 'Test bank', ledgerType: 'BK' },
      ],
    }),
  );
  await page.route('**/api/books/vouchers', async route => {
    posts += 1;
    expect(route.request().postDataJSON()).toMatchObject({
      voucherType: 'pdc_receipt',
      partyLedgerId: 'party',
      contraLedgerId: 'bank',
      amount: 125,
      instrumentRef: 'CH-2',
      maturityDate: '2026-05-01',
      narration: null,
      voucherNumber: null,
    });
    await held;
    await route.fulfill({ json: { id: 'new-pdc' } });
  });
  await page.goto('/tests/e2e/fixtures/book-pdc-import.html');
  await page.getByRole('button', { name: 'PDC receipt', exact: true }).click();
  await page.getByLabel('Party', { exact: true }).click();
  await page.getByText('Test party', { exact: true }).click();
  await page.getByLabel('Bank / cash', { exact: true }).click();
  await page.getByText('Test bank', { exact: true }).click();
  await page.getByLabel('Amount', { exact: true }).fill('125');
  await page.getByLabel('Maturity date').fill('2026-05-01');
  await page.getByLabel('Cheque / instrument no.').fill(' CH-2 ');
  await page.getByRole('button', { name: 'Save PDC' }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'New PDC receipt' })).toBeVisible();
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(posts).toBe(1);
});

test('books PDC import retries workspace refresh without reuploading and retains coverage issues', async ({ page }) => {
  let uploads = 0;
  await page.route('**/api/books/summary', route => route.fulfill({ json: { lockDate: null } }));
  await page.route('**/api/books/import/miracle', route => {
    uploads += 1;
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    return route.fulfill({
      json: {
        jobId: 'job',
        summary: {
          companyName: 'Fixture company',
          coverage: {
            parties: { source: 3, imported: 2, skipped: 1, skipReason: 'Duplicate party' },
            estimatesBooksOnly: 2,
          },
        },
        errors: [{ stage: 'party', message: 'Synthetic row issue', row: 4 }],
        warnings: [{ stage: 'voucher', message: 'Synthetic warning' }],
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/book-pdc-import.html?upload');
  await page
    .getByLabel('Choose file', { exact: true })
    .setInputFiles({ name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from('mocked archive') });
  await expect(page.getByText(/Import completed, but the workspace could not refresh/)).toBeVisible();
  await expect(page.getByLabel('Choose file', { exact: true })).toBeDisabled();
  await expect(page.getByText('Duplicate party')).toBeVisible();
  await expect(page.getByText('Synthetic row issue row 4 [party]')).toBeVisible();
  await expect(page.getByText('Synthetic warning [voucher]')).toBeVisible();
  await page.getByRole('button', { name: 'Retry refresh' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('refreshed');
  await expect(page.getByLabel('Choose file', { exact: true })).toBeEnabled();
  expect(uploads).toBe(1);
});

test('books PDC import cancellation keeps confirmation open while saving', async ({ page }) => {
  let cancelled = false;
  let posts = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/books/vouchers?*', route =>
    route.fulfill({
      json: cancelled
        ? []
        : [
            {
              id: 'pdc',
              voucherType: 'pdc_payment',
              voucherDate: '2026-04-01',
              partyName: 'Test party',
              amount: 125,
              instrumentRef: 'CH-3',
              memoStatus: 'open',
            },
          ],
    }),
  );
  await page.route('**/api/books/vouchers/pdc/cancel-memo', async route => {
    posts += 1;
    expect(route.request().postDataJSON()).toEqual({});
    await held;
    cancelled = true;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/tests/e2e/fixtures/book-pdc-import.html');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel post-dated cheque' });
  await expect(dialog).toContainText('CH-3');
  await dialog.getByRole('button', { name: 'Cancel cheque', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Keep cheque' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('No PDC vouchers in this filter')).toBeVisible();
  expect(posts).toBe(1);
});

test('verification layouts discard stale search results', async ({ page }) => {
  let release!: () => void;
  let received!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  const started = new Promise<void>(resolve => {
    received = resolve;
  });
  await page.route('**/api/search?*', async route => {
    const old = new URL(route.request().url()).searchParams.get('q') === 'old';
    if (old) {
      received();
      await held;
    }
    await route.fulfill({
      json: {
        products: [{ id: 'p', name: old ? 'Old product' : 'New product', price: 10, stock: 1 }],
        customers: [],
        vendors: [],
        barcodes: [],
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/verification.html');
  const query = page.getByLabel('Search or enter barcode');
  await query.fill('old');
  await started;
  await query.fill('new');
  await expect(page.getByText('New product', { exact: true })).toBeVisible();
  release();
  await expect(page.getByText('Old product', { exact: true })).toHaveCount(0);
});

test('verification layouts separate request failure from not found and support Enter retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/search?*', route =>
    route.fulfill({ json: { products: [], customers: [], vendors: [], barcodes: [] } }),
  );
  await page.route('**/api/products/verify/TEST-1', route => {
    attempts += 1;
    return attempts === 1
      ? route.fulfill({ status: 500, json: { error: 'Synthetic verification failure' } })
      : route.fulfill({ json: { found: false } });
  });
  await page.goto('/tests/e2e/fixtures/verification.html');
  await page.getByLabel('Search or enter barcode').fill('TEST-1');
  await page.getByLabel('Search or enter barcode').press('Enter');
  await expect(page.getByRole('alert')).toContainText('Synthetic verification failure');
  await expect(page.getByRole('heading', { name: 'Product not found' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Product not found' })).toBeVisible();
  expect(attempts).toBe(2);
});

test('verification layouts invalidate a late verification when query changes', async ({ page }) => {
  let release!: () => void;
  let received!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  const started = new Promise<void>(resolve => {
    received = resolve;
  });
  await page.route('**/api/search?*', route =>
    route.fulfill({ json: { products: [], customers: [], vendors: [], barcodes: [] } }),
  );
  await page.route('**/api/products/verify/OLD', async route => {
    received();
    await held;
    await route.fulfill({ json: { found: false } });
  });
  await page.goto('/tests/e2e/fixtures/verification.html');
  const query = page.getByLabel('Search or enter barcode');
  await query.fill('OLD');
  await query.press('Enter');
  await started;
  await query.fill('NEW');
  release();
  await expect(page.getByText('No search matches. Enter a full barcode to verify it.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Product not found' })).toHaveCount(0);
  await expect(query).toHaveValue('NEW');
});

test('verification layouts mobile drill-down retains feature gates, zero values and scan action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tests/e2e/fixtures/verification.html?mobile');
  await expect(page.getByRole('heading', { name: 'Fixture product' })).toBeVisible();
  await expect(page.getByText('0%', { exact: true })).toBeVisible();
  await expect(page.getByText('Sale price: ₹0', { exact: true })).toBeVisible();
  await expect(page.getByText('Hidden customer')).toHaveCount(0);
  await expect(page.getByText('Hidden phone')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Warranty', exact: true })).toBeVisible();
  await expect(page.getByText('Fixture replacement', { exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Scan another barcode' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('scan');
  await page.getByRole('button', { name: 'Back to search', exact: true }).click();
  await expect(page.getByLabel('Search or enter barcode')).toHaveValue('TEST-1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('verification layouts preserve staff totals and clear staff when searching again', async ({ page }, testInfo) => {
  await page.route('**/api/search?*', route =>
    route.fulfill({
      json: {
        products: [],
        customers: [],
        vendors: [],
        barcodes: [],
        staff: [{ name: 'Test staff', totalPaid: 120, payments: 4, lastPayment: '2026-04-01' }],
      },
    }),
  );
  await page.route('**/api/payroll?*', route => {
    expect(new URL(route.request().url()).searchParams.get('staffName')).toBe('Test staff');
    return route.fulfill({
      json: [
        { id: 'salary', amount: 100, paymentDate: '2026-04-01', paymentType: 'salary', paymentMethod: 'Cash' },
        { id: 'bonus', amount: 20, paymentDate: '2026-04-01', paymentType: 'bonus', paymentMethod: 'Cash' },
        { id: 'advance', amount: 50, paymentDate: '2026-04-01', paymentType: 'advance', paymentMethod: 'Cash' },
        { id: 'repay', amount: 10, paymentDate: '2026-04-01', paymentType: 'advance_repay', paymentMethod: 'Cash' },
      ],
    });
  });
  await page.goto('/tests/e2e/fixtures/verification.html');
  await page.getByLabel('Search or enter barcode').fill('Test staff');
  await page.getByRole('button', { name: 'Test staff', exact: true }).click();
  const detail = page.getByRole('region', { name: 'Selected record', exact: true });
  await expect(detail.getByRole('heading', { name: 'Test staff — Payment history' })).toBeVisible();
  await expect(detail.locator('.report-metrics')).toContainText('Total paid₹120');
  await expect(detail.locator('.report-metrics')).toContainText('Advance due₹40');
  await page.screenshot({ path: testInfo.outputPath('verification-web.png'), fullPage: true });
  await page.getByLabel('Search or enter barcode').fill('another');
  await expect(detail.getByRole('heading', { name: 'Test staff — Payment history' })).toHaveCount(0);
});

test('rewards layouts protect pending redemption and recover a failed balance refresh without reposting', async ({
  page,
}) => {
  let posts = 0;
  let failBalance = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 100, minPoints: 50 } }));
  await page.route('**/api/dashboard/rewards-summary', route => route.fulfill({ json: { vendors: [] } }));
  await page.route('**/api/rewards/balance', route =>
    failBalance
      ? route.fulfill({ status: 500, json: { error: 'Synthetic balance failure' } })
      : route.fulfill({ json: { balance: posts ? 150 : 200 } }),
  );
  await page.route('**/api/rewards', async route => {
    if (route.request().method() === 'POST') {
      posts += 1;
      expect(route.request().postDataJSON()).toEqual({
        userId: 'D1',
        points: 50,
        type: 'Redeemed',
        description: 'Points redeemed',
      });
      await held;
      failBalance = true;
      await route.fulfill({ json: { id: 'redemption' } });
    } else await route.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/rewards.html');
  await page.getByRole('button', { name: 'Redeem points', exact: true }).click();
  await page.getByLabel('Points to redeem').fill('50');
  await page.getByRole('button', { name: 'Redeem', exact: true }).click();
  await expect(page.getByLabel('Points to redeem')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Redeem points' })).toBeVisible();
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic balance failure');
  await expect(page.getByRole('button', { name: 'Redeem points', exact: true })).toBeDisabled();
  failBalance = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('150 pts');
  expect(posts).toBe(1);
});

test('rewards layouts block redemption until settings load and enforce the configured balance minimum', async ({
  page,
}) => {
  let settingsFail = true;
  let posts = 0;
  await page.route('**/api/redemption-settings', route =>
    settingsFail
      ? route.fulfill({ status: 500, json: { error: 'Synthetic settings failure' } })
      : route.fulfill({ json: { minBalance: 300, minPoints: 50 } }),
  );
  await page.route('**/api/dashboard/rewards-summary', route => route.fulfill({ json: { vendors: [] } }));
  await page.route('**/api/rewards/balance', route => route.fulfill({ json: { balance: 200 } }));
  await page.route('**/api/rewards', route => {
    if (route.request().method() === 'POST') posts++;
    return route.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/rewards.html');
  await expect(page.getByRole('alert')).toContainText('Synthetic settings failure');
  await expect(page.getByRole('button', { name: 'Redeem points', exact: true })).toBeDisabled();
  settingsFail = false;
  await page.getByRole('button', { name: 'Retry settings' }).click();
  await page.getByRole('button', { name: 'Redeem points', exact: true }).click();
  await page.getByLabel('Points to redeem').fill('50');
  await page.getByRole('button', { name: 'Redeem', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Minimum balance of 300 pts');
  expect(posts).toBe(0);
});

test('rewards layouts discard late filtered history', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  const requested = new Promise<void>(resolve => {
    started = resolve;
  });
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 100, minPoints: 50 } }));
  await page.route('**/api/dashboard/rewards-summary', route => route.fulfill({ json: { vendors: [] } }));
  await page.route('**/api/rewards/balance', route => route.fulfill({ json: { balance: 200 } }));
  await page.route('**/api/rewards', route => route.fulfill({ json: [] }));
  await page.route('**/api/rewards?*', async route => {
    const type = new URL(route.request().url()).searchParams.get('type');
    if (type === 'Earned') {
      started();
      await held;
    }
    await route.fulfill({ json: [{ id: type, description: `${type} fixture`, date: '2026-04-01', points: 50, type }] });
  });
  await page.goto('/tests/e2e/fixtures/rewards.html');
  await page.getByRole('button', { name: 'Earned', exact: true }).click();
  await requested;
  await page.getByRole('button', { name: 'Redeemed', exact: true }).click();
  await expect(page.getByText('Redeemed fixture', { exact: true })).toBeVisible();
  release();
  await expect(page.getByText('Earned fixture', { exact: true })).toHaveCount(0);
});

test('rewards layouts mobile preserves vendor scoping and redemption payload', async ({ page }, testInfo) => {
  await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  await page.setViewportSize({ width: 390, height: 844 });
  let posts = 0;
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 100, minPoints: 50 } }));
  await page.route('**/api/dashboard/vendor/vendor-1', route =>
    route.fulfill({ json: { vendor: { name: 'Test vendor', totalSales: 2, totalRewardPoints: posts ? 150 : 200 } } }),
  );
  await page.route('**/api/rewards?*', route => {
    expect(new URL(route.request().url()).searchParams.get('vendorId')).toBe('vendor-1');
    return route.fulfill({
      json: [{ id: 'r', description: 'Sale reward', date: '2026-04-01', points: 200, type: 'Earned' }],
    });
  });
  await page.route('**/api/rewards', route => {
    posts++;
    expect(route.request().postDataJSON()).toMatchObject({ vendorId: 'vendor-1', points: 50, type: 'Redeemed' });
    return route.fulfill({ json: { id: 'redeemed' } });
  });
  await page.goto('/tests/e2e/fixtures/rewards.html?vendor');
  await expect(page.locator('.care-mobile')).toBeVisible();
  await expect(page.getByText('Sale reward', { exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('rewards-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Redeem points', exact: true }).click();
  await page.getByLabel('Points to redeem').fill('50');
  await page.getByRole('button', { name: 'Redeem', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('150 pts');
  expect(posts).toBe(1);
});

test('warranty replacement layouts guard activation and retry refresh without another post', async ({ page }) => {
  let posts = 0;
  let fail = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/warranties?*', route =>
    fail
      ? route.fulfill({ status: 500, json: { error: 'Synthetic warranty failure' } })
      : route.fulfill({ json: { data: [], page: 1, totalPages: 1, total: 0 } }),
  );
  await page.route('**/api/warranties', async route => {
    posts++;
    expect(route.request().postDataJSON()).toEqual({
      barcode: 'W-1',
      customerName: 'Test customer',
      customerPhone: '12345',
    });
    await held;
    fail = true;
    await route.fulfill({ json: { id: 'w' } });
  });
  await page.goto('/tests/e2e/fixtures/warranty-replacements.html');
  await page.getByRole('button', { name: 'Activate new warranty' }).click();
  await page.getByLabel('Barcode (scan or enter)').fill('W-1');
  await page.getByLabel('Customer name', { exact: true }).fill('Test customer');
  await page.getByLabel('Phone number').fill('12345');
  await page.getByRole('button', { name: 'Activate warranty', exact: true }).click();
  await expect(page.getByLabel('Customer name', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic warranty failure');
  fail = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByText('No warranties found for these filters.')).toBeVisible();
  expect(posts).toBe(1);
});

test('warranty replacement layouts mobile retains vendor filters and expired status while editing', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  await page.setViewportSize({ width: 390, height: 844 });
  let updated = false;
  const row = () => ({
    id: 'w',
    barcode: 'W-1',
    productName: 'Test product',
    customerName: updated ? 'Updated customer' : 'Test customer',
    customerPhone: '12345',
    activationDate: '2025-01-01',
    expiryDate: '2026-01-01',
    status: 'Expired',
    replacedBarcode: null,
  });
  await page.route('**/api/warranties?*', route => {
    expect(new URL(route.request().url()).searchParams.get('vendorId')).toBe('vendor-1');
    return route.fulfill({ json: { data: [row()], page: 1, totalPages: 1, total: 1 } });
  });
  await page.route('**/api/warranties/w', route => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toEqual({
      customerName: 'Updated customer',
      customerPhone: '12345',
      status: 'Expired',
      replacedBarcode: null,
    });
    updated = true;
    return route.fulfill({ json: row() });
  });
  await page.goto('/tests/e2e/fixtures/warranty-replacements.html?vendor&mobile');
  await expect(page.getByText('W-1', { exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('Expired');
  await page.getByRole('button', { name: 'View details' }).click();
  const dialog = page.getByRole('dialog', { name: 'Warranty details' });
  await expect(dialog.getByRole('combobox', { name: 'Status', exact: true })).toHaveValue('Expired');
  await dialog.getByLabel('Customer', { exact: true }).fill(' Updated customer ');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByLabel('Customer', { exact: true })).toHaveValue('Updated customer');
  await dialog.getByLabel('Close', { exact: true }).click();
  await expect(page.getByRole('region', { name: 'Warranty register', exact: true })).toContainText('Updated customer');
  await page.screenshot({ path: testInfo.outputPath('warranty-mobile.png'), fullPage: true });
});

test('warranty replacement layouts ignore old and new barcode checks after inputs change', async ({ page }) => {
  let releaseOld!: () => void;
  let releaseNew!: () => void;
  let oldStarted!: () => void;
  let newStarted!: () => void;
  const oldHeld = new Promise<void>(resolve => {
    releaseOld = resolve;
  });
  const newHeld = new Promise<void>(resolve => {
    releaseNew = resolve;
  });
  const oldRequest = new Promise<void>(resolve => {
    oldStarted = resolve;
  });
  const newRequest = new Promise<void>(resolve => {
    newStarted = resolve;
  });
  await page.route('**/api/replacements', route => route.fulfill({ json: [] }));
  await page.route('**/api/replacements/validate-old/*', async route => {
    const stale = route.request().url().endsWith('/OLD-A');
    if (stale) {
      oldStarted();
      await oldHeld;
    }
    await route.fulfill({
      json: {
        valid: true,
        vendorId: 'vendor-1',
        vendorName: stale ? 'Stale vendor' : 'Current vendor',
        customerName: stale ? 'Stale customer' : 'Current customer',
        customerPhone: '12345',
      },
    });
  });
  await page.route('**/api/replacements/validate-new/*?*', async route => {
    newStarted();
    await newHeld;
    await route.fulfill({ json: { valid: true } });
  });
  await page.goto('/tests/e2e/fixtures/warranty-replacements.html?replacement');
  await page.getByRole('button', { name: 'Record replacement', exact: true }).click();
  const old = page.getByLabel('Old barcode (damaged)');
  await old.fill('OLD-A');
  await page.getByRole('button', { name: 'Verify old barcode' }).click();
  await oldRequest;
  await old.fill('OLD-B');
  await page.getByRole('button', { name: 'Verify old barcode' }).click();
  await expect(page.getByText('Verified vendor: Current vendor')).toBeVisible();
  const oldResponse = page.waitForResponse(response => response.url().endsWith('/OLD-A'));
  releaseOld();
  await oldResponse;
  await expect(page.getByLabel('Customer name', { exact: true })).toHaveValue('Current customer');
  await page.getByLabel('New barcode (replacement)').fill('NEW-A');
  await page.getByRole('button', { name: 'Verify new barcode' }).click();
  await newRequest;
  await old.fill('OLD-C');
  const newResponse = page.waitForResponse(response => response.url().includes('/validate-new/'));
  releaseNew();
  await newResponse;
  await page.getByRole('button', { name: 'Save replacement' }).click();
  await expect(page.getByText('Please verify old barcode first', { exact: true })).toBeVisible();
  await expect(page.getByText('New barcode is allocated to vendor', { exact: true })).toHaveCount(0);
});

test('warranty replacement layouts preserve replacement payload and pending save guards', async ({ page }) => {
  let posts = 0;
  let fail = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/replacements', async route => {
    if (route.request().method() === 'POST') {
      posts++;
      expect(route.request().postDataJSON()).toEqual({
        oldBarcode: 'OLD',
        newBarcode: 'NEW',
        customerName: 'Test customer',
        customerPhone: '12345',
        replacedDate: '2026-04-01',
        reason: 'Damaged',
        vendorId: 'vendor-1',
      });
      await held;
      fail = true;
      await route.fulfill({ json: { id: 'replacement' } });
    } else
      await (fail
        ? route.fulfill({ status: 500, json: { error: 'Synthetic replacement failure' } })
        : route.fulfill({ json: [] }));
  });
  await page.route('**/api/replacements/validate-old/OLD', route =>
    route.fulfill({
      json: {
        valid: true,
        vendorId: 'vendor-1',
        vendorName: 'Test vendor',
        customerName: 'Test customer',
        customerPhone: '12345',
      },
    }),
  );
  await page.route('**/api/replacements/validate-new/NEW?*', route => {
    expect(new URL(route.request().url()).searchParams.get('vendorId')).toBe('vendor-1');
    return route.fulfill({ json: { valid: true } });
  });
  await page.goto('/tests/e2e/fixtures/warranty-replacements.html?replacement');
  await page.getByRole('button', { name: 'Record replacement', exact: true }).click();
  await page.getByLabel('Old barcode (damaged)').fill(' OLD ');
  await page.getByRole('button', { name: 'Verify old barcode' }).click();
  await expect(page.getByLabel('Customer name', { exact: true })).toHaveValue('Test customer');
  await page.getByLabel('New barcode (replacement)').fill(' NEW ');
  await page.getByRole('button', { name: 'Verify new barcode' }).click();
  await expect(page.getByText('New barcode is allocated to vendor')).toBeVisible();
  await page.getByLabel('Replaced date').fill('2026-04-01');
  await page.getByLabel('Reason (optional)').fill(' Damaged ');
  await page.getByRole('button', { name: 'Save replacement' }).click();
  await expect(page.getByLabel('Old barcode (damaged)')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic replacement failure');
  fail = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByText('No replacements recorded yet.')).toBeVisible();
  expect(posts).toBe(1);
});

test('reward rules layouts mobile read-only disables settings and hides mutation actions', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 0, minPoints: 50 } }));
  await page.route('**/api/reward-rules', route =>
    route.fulfill({
      json: [{ id: 'rule', productsSoldThreshold: 10, rewardPoints: 0, description: 'Fixture milestone' }],
    }),
  );
  await page.goto('/tests/e2e/fixtures/reward-rules.html?readonly&mobile');
  await expect(page.getByLabel('Minimum balance to redeem (pts)')).toHaveValue('0');
  await expect(page.getByLabel('Minimum balance to redeem (pts)')).toBeDisabled();
  await expect(page.getByLabel('Minimum points per redemption')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save redemption settings' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add rule', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Edit rule for/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Delete rule for/ })).toHaveCount(0);
  await expect(page.getByText('0 pts', { exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('reward-rules-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Back to masters' }).click();
  await expect(page.getByLabel('Last action')).toHaveText('back');
});

test('reward rules layouts guard settings save and display returned values', async ({ page }) => {
  let puts = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/reward-rules', route => route.fulfill({ json: [] }));
  await page.route('**/api/redemption-settings', async route => {
    if (route.request().method() === 'PUT') {
      puts++;
      expect(route.request().postDataJSON()).toEqual({ minBalance: 0, minPoints: 25 });
      await held;
      await route.fulfill({ json: { minBalance: 0, minPoints: 30 } });
    } else await route.fulfill({ json: { minBalance: 100, minPoints: 50 } });
  });
  await page.goto('/tests/e2e/fixtures/reward-rules.html');
  await page.getByLabel('Minimum balance to redeem (pts)').fill('0');
  await page.getByLabel('Minimum points per redemption').fill('25');
  await page.getByRole('button', { name: 'Save redemption settings' }).click();
  await expect(page.getByLabel('Minimum points per redemption')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Back to masters' })).toBeDisabled();
  release();
  await expect(page.getByLabel('Minimum points per redemption')).toHaveValue('30');
  await expect(page.getByText('Redemption settings saved.')).toBeVisible();
  expect(puts).toBe(1);
});

test('reward rules layouts preserve settings drafts through create and failed rules refresh', async ({ page }) => {
  let posts = 0;
  let fail = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 100, minPoints: 50 } }));
  await page.route('**/api/reward-rules', async route => {
    if (route.request().method() === 'POST') {
      posts++;
      expect(route.request().postDataJSON()).toEqual({
        productsSoldThreshold: 10,
        rewardPoints: 0,
        description: 'Test rule',
      });
      await held;
      fail = true;
      await route.fulfill({ json: { id: 'rule' } });
    } else
      await (fail
        ? route.fulfill({ status: 500, json: { error: 'Synthetic rules failure' } })
        : route.fulfill({ json: [] }));
  });
  await page.goto('/tests/e2e/fixtures/reward-rules.html');
  await page.getByLabel('Minimum balance to redeem (pts)').fill('777');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  await page.getByLabel('Reward points', { exact: true }).fill('0');
  await page.getByLabel('Description', { exact: true }).fill('Test rule');
  await page.getByRole('button', { name: 'Save rule', exact: true }).click();
  await expect(page.getByLabel('Reward points', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic rules failure');
  fail = false;
  await page.getByRole('button', { name: 'Retry rules' }).click();
  await expect(page.getByText('No reward rules yet.')).toBeVisible();
  await expect(page.getByLabel('Minimum balance to redeem (pts)')).toHaveValue('777');
  expect(posts).toBe(1);
});

test('reward rules layouts retain failed deletion and guard confirmation while retrying', async ({ page }) => {
  let deletes = 0;
  let deleted = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/redemption-settings', route => route.fulfill({ json: { minBalance: 100, minPoints: 50 } }));
  await page.route('**/api/reward-rules', route =>
    route.fulfill({
      json: deleted ? [] : [{ id: 'rule', productsSoldThreshold: 10, rewardPoints: 100, description: 'Test rule' }],
    }),
  );
  await page.route('**/api/reward-rules/rule', async route => {
    expect(route.request().method()).toBe('DELETE');
    deletes++;
    if (deletes === 1) await route.fulfill({ status: 500, json: { error: 'Synthetic delete failure' } });
    else {
      await held;
      deleted = true;
      await route.fulfill({ json: { ok: true } });
    }
  });
  await page.goto('/tests/e2e/fixtures/reward-rules.html');
  await page.getByRole('button', { name: 'Delete rule for 10 sold' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete reward rule' });
  await expect(dialog).toContainText('100 reward points');
  await dialog.getByRole('button', { name: 'Delete rule', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Synthetic delete failure');
  await dialog.getByRole('button', { name: 'Delete rule', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Keep rule' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('No reward rules yet.')).toBeVisible();
  expect(deletes).toBe(2);
});

test('user access layouts do not fetch or show management for non-admin users', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/**', route => {
    requests++;
    return route.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/user-access.html?staff');
  await expect(page.getByRole('button', { name: 'Add User', exact: true })).toHaveCount(0);
  await expect(page.locator('.care-workspace')).toHaveCount(0);
  expect(requests).toBe(0);
});

test('user access layouts fail closed on user-list errors and retain plan/self/deleted guards', async ({ page }) => {
  let fail = true;
  await page.route('**/api/vendors', route => route.fulfill({ json: [] }));
  await page.route('**/api/branches', route => route.fulfill({ json: [] }));
  await page.route('**/api/admin/users?*', route =>
    fail
      ? route.fulfill({ status: 500, json: { error: 'Synthetic users failure' } })
      : route.fulfill({
          json: {
            planMaxUsers: 2,
            users: [
              { id: 'admin', name: 'Me', email: 'me@example.test', role: 'Admin' },
              { id: 'staff', name: 'Staff person', email: 'staff@example.test', role: 'Staff' },
              { id: 'deleted', name: 'Deleted user', email: 'deleted-123@invalid.local' },
            ],
          },
        }),
  );
  await page.goto('/tests/e2e/fixtures/user-access.html');
  await expect(page.getByRole('alert')).toContainText('Synthetic users failure');
  await expect(page.getByRole('button', { name: 'Add User', exact: true })).toBeDisabled();
  fail = false;
  await page.getByRole('button', { name: 'Retry users' }).click();
  await expect(page.getByText('2 of 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add User', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Delete Me', exact: true })).toHaveCount(0);
  await expect(page.getByText('Deleted user', { exact: true })).toHaveCount(0);
});

test('user access layouts guard vendor creation and preserve branch and role payload', async ({ page }) => {
  let posts = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/vendors', route => route.fulfill({ json: [{ id: 'vendor-1', name: 'Test vendor' }] }));
  await page.route('**/api/branches', route => route.fulfill({ json: [{ id: 'branch-1', name: 'Test branch' }] }));
  await page.route('**/api/admin/users?*', route => route.fulfill({ json: { planMaxUsers: 5, users: [] } }));
  await page.route('**/api/admin/users', async route => {
    posts++;
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({
      adminUserId: 'admin',
      name: 'Test user',
      email: 'fixture@example.test',
      role: 'Vendor',
      vendorId: 'vendor-1',
      branchId: 'branch-1',
    });
    expect(body.permissions.settings).toBe('hidden');
    expect(body.permissions.distribution).toBe('view');
    await held;
    await route.fulfill({ json: { id: 'new-user' } });
  });
  await page.goto('/tests/e2e/fixtures/user-access.html');
  await page.getByRole('button', { name: 'Add User', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create new user' });
  await dialog.getByLabel('Name', { exact: true }).fill('Test user');
  await dialog.getByLabel('Email', { exact: true }).fill('fixture@example.test');
  await dialog.getByLabel('Password', { exact: true }).fill('Synthetic-only-123');
  await expect(dialog.getByRole('radio', { name: 'Settings Write', exact: true })).toBeDisabled();
  await dialog.getByRole('combobox', { name: 'Role (preset)', exact: true }).selectOption('Vendor');
  await dialog.getByRole('combobox', { name: 'Vendor (required)', exact: true }).selectOption('vendor-1');
  await dialog.getByRole('combobox', { name: 'Branch', exact: true }).selectOption('branch-1');
  await dialog.getByRole('button', { name: 'Create user', exact: true }).click();
  await expect(dialog.getByLabel('Name', { exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toHaveCount(0);
  expect(posts).toBe(1);
});

test('user access layouts mobile preserves legacy print permissions and clearing a branch', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  let puts = 0;
  await page.route('**/api/vendors', route => route.fulfill({ json: [] }));
  await page.route('**/api/branches', route => route.fulfill({ json: [{ id: 'branch-1', name: 'Test branch' }] }));
  await page.route('**/api/admin/users?*', route =>
    route.fulfill({
      json: {
        planMaxUsers: 5,
        users: [
          {
            id: 'staff',
            name: 'Test staff',
            email: 'staff@example.test',
            role: 'Warehouse',
            branchId: 'branch-1',
            permissions: { distribution: 'print', settings: 'hidden', warranty: 'hidden' },
          },
        ],
      },
    }),
  );
  await page.route('**/api/admin/users/staff', route => {
    puts++;
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toEqual({
      adminUserId: 'admin',
      role: 'Warehouse',
      permissions: { distribution: 'print', settings: 'hidden', warranty: 'hidden' },
      branchId: '',
    });
    return route.fulfill({ json: { id: 'staff' } });
  });
  await page.goto('/tests/e2e/fixtures/user-access.html?mobile');
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Permissions for Test staff' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit permissions: Test staff' });
  await expect(dialog.getByRole('radio', { name: 'Distribution Read', exact: true })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: 'Settings Write', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('group', { name: 'Warranty', exact: true })).toHaveCount(0);
  await dialog.getByRole('combobox', { name: 'Branch', exact: true }).selectOption('');
  await page.screenshot({ path: testInfo.outputPath('user-access-mobile.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(puts).toBe(1);
});

test('user access layouts retain lookup failure and recover delete refresh without repeating deletion', async ({
  page,
}) => {
  let failLookup = true;
  let deleted = false;
  let failList = false;
  let deletes = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/vendors', route => route.fulfill({ json: [] }));
  await page.route('**/api/branches', route =>
    failLookup
      ? route.fulfill({ status: 500, json: { error: 'Synthetic branch failure' } })
      : route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/users?*', route =>
    failList
      ? route.fulfill({ status: 500, json: { error: 'Synthetic refresh failure' } })
      : route.fulfill({
          json: {
            planMaxUsers: 5,
            users: deleted ? [] : [{ id: 'staff', name: 'Test staff', email: 'staff@example.test', role: 'Staff' }],
          },
        }),
  );
  await page.route('**/api/admin/users/staff', async route => {
    expect(route.request().method()).toBe('DELETE');
    deletes++;
    await held;
    deleted = true;
    failList = true;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/tests/e2e/fixtures/user-access.html');
  await page.getByRole('button', { name: 'Permissions for Test staff' }).click();
  const editor = page.getByRole('dialog');
  await expect(editor.getByRole('alert')).toContainText('Synthetic branch failure');
  await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  failLookup = false;
  await editor.getByRole('button', { name: 'Retry choices' }).click();
  await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Test staff', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete user?' });
  await expect(confirm).toContainText('anonymized and cannot log in');
  await confirm.getByRole('button', { name: 'Delete user', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(confirm).toBeVisible();
  release();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Synthetic refresh failure');
  failList = false;
  await page.getByRole('button', { name: 'Retry users' }).click();
  await expect(page.getByText('No active users found.')).toBeVisible();
  expect(deletes).toBe(1);
});

test.describe('communications settings', () => {
  const route = '/tests/e2e/fixtures/communications.html';
  const settings = {
    smtpHost: 'smtp.example.test',
    smtpPort: 587,
    smtpUser: 'sender@example.test',
    hasPassword: true,
    fromName: 'Demo',
    fromEmail: 'sender@example.test',
    useSsl: false,
    invoiceSubject: 'Invoice {invoiceNumber}',
    invoiceTemplate: 'Hi {customerName}',
  };

  test('email load retry, saved-only test and pending write guards preserve credentials', async ({ page }) => {
    let reads = 0;
    let writes = 0;
    let sends = 0;
    let body: Record<string, unknown> = {};
    let release: (() => void) | undefined;
    await page.route('**/api/email/settings', async r => {
      if (r.request().method() === 'PUT') {
        writes++;
        body = r.request().postDataJSON();
        await new Promise<void>(resolve => {
          release = resolve;
        });
        await r.fulfill({ json: { ...settings, fromName: body.fromName } });
      } else if (++reads === 1) await r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      else await r.fulfill({ json: settings });
    });
    await page.route('**/api/email/test', async r => {
      sends++;
      await r.fulfill({ json: { ok: true } });
    });
    await page.goto(route);
    await expect(page.getByRole('alert')).toContainText('could not be loaded');
    await expect(page.getByRole('button', { name: 'Save email settings' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry email settings' }).click();
    await page.getByLabel('Sender name').fill('Updated sender');
    await expect(page.getByRole('button', { name: 'Send test email' })).toBeDisabled();
    await page.getByRole('button', { name: 'Save email settings' }).click();
    await expect(page.getByLabel('Sender name')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Invoice template', exact: true })).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    expect(body).not.toHaveProperty('smtpPassword');
    expect(body.smtpHost).toBe(settings.smtpHost);
    release!();
    await expect(page.getByRole('status')).toContainText('Email settings saved');
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByRole('status')).toContainText('Test email sent to sender@example.test');
    expect(sends).toBe(1);
  });

  test('mobile email history retries failures and displays readable delivery cards', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/email/settings', r => r.fulfill({ json: settings }));
    let reads = 0;
    await page.route('**/api/email/log', r =>
      ++reads === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({
            json: [
              {
                id: '1',
                to_email: 'client@example.test',
                to_name: 'Demo customer',
                subject: 'Invoice 123',
                status: 'failed',
                error_message: 'Recipient rejected',
                sent_at: '2026-01-01T09:00:00Z',
              },
            ],
          }),
    );
    await page.goto(`${route}?mobile&dark`);
    await page.getByRole('button', { name: 'Delivery history' }).click();
    await expect(page.getByRole('alert')).toContainText('history could not be loaded');
    await expect(page.getByText('No emails sent yet.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry email history' }).click();
    await expect(page.locator('.report-ledger-cards')).toContainText('Recipient rejected');
    await expect(page.getByRole('table')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('communications-mobile.png'), fullPage: true });
  });

  test('email template insertion and password save keep drafts after failure', async ({ page }) => {
    let writes = 0;
    let body: Record<string, unknown> = {};
    await page.route('**/api/email/settings', r => {
      if (r.request().method() === 'GET') return r.fulfill({ json: settings });
      body = r.request().postDataJSON();
      return ++writes === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({ json: { ...settings, invoiceTemplate: body.invoiceTemplate } });
    });
    await page.goto(route);
    await page.getByLabel('App password').fill('synthetic-test-password');
    await page.getByRole('button', { name: 'Invoice template', exact: true }).click();
    await page.getByLabel('Email body').fill('Hello ');
    await page.getByRole('button', { name: '{customerName}', exact: true }).click();
    await page.getByRole('button', { name: 'Save email settings' }).click();
    await expect(page.getByRole('alert')).toContainText('Your changes are still here');
    await expect(page.getByLabel('Email body')).toHaveValue('Hello {customerName}');
    await page.getByRole('button', { name: 'Save email settings' }).click();
    await expect(page.getByRole('status')).toContainText('Email settings saved');
    expect(body.smtpPassword).toBe('synthetic-test-password');
    await page.getByRole('button', { name: 'Sender setup', exact: true }).click();
    await expect(page.getByLabel('App password')).toHaveValue('');
  });

  test('WhatsApp resumes pending sessions and recovers status without repeating writes', async ({ page }) => {
    let reads = 0;
    let deletes = 0;
    await page.route('**/api/settings/bill', r => r.fulfill({ json: { whatsappInvoiceTemplate: 'Hello' } }));
    await page.route('**/api/whatsapp-web/status', r => {
      reads++;
      if (reads === 3) return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      return r.fulfill({
        json: {
          status: reads === 1 ? 'connecting' : deletes ? 'disconnected' : 'connected',
          phoneNumber: '910000000000',
          qrDataUrl: null,
        },
      });
    });
    await page.route('**/api/whatsapp-web/disconnect', r => {
      deletes++;
      return r.fulfill({ json: { ok: true } });
    });
    await page.goto(`${route}?whatsapp&desktop`);
    await expect(page.locator('.care-desktop')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Disconnect WhatsApp' })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Disconnect WhatsApp' }).click();
    await expect(page.getByRole('alert')).toContainText('status is unavailable');
    await page.getByRole('button', { name: 'Retry connection status' }).click();
    await expect(page.getByRole('button', { name: 'Connect WhatsApp', exact: true })).toBeVisible();
    expect(deletes).toBe(1);
  });

  test('WhatsApp template load and save errors retain edits; reminders retry on mobile', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let reads = 0;
    let writes = 0;
    let reminders = 0;
    let body: unknown;
    await page.route('**/api/whatsapp-web/status', r =>
      r.fulfill({ json: { status: 'disconnected', qrDataUrl: null, phoneNumber: null } }),
    );
    await page.route('**/api/settings/bill', r => {
      if (r.request().method() !== 'GET') {
        body = r.request().postDataJSON();
        return ++writes === 1 ? r.fulfill({ status: 503, json: { error: 'Unavailable' } }) : r.fulfill({ json: body });
      }
      return ++reads === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({ json: { whatsappInvoiceTemplate: 'Existing template' } });
    });
    await page.route('**/api/whatsapp/reminders', r =>
      ++reminders === 1 ? r.fulfill({ status: 503, json: { error: 'Unavailable' } }) : r.fulfill({ json: [] }),
    );
    await page.goto(`${route}?whatsapp&mobile`);
    await page.getByRole('button', { name: 'Invoice message', exact: true }).click();
    await page.getByRole('button', { name: 'Retry WhatsApp template' }).click();
    const input = page.getByLabel('WhatsApp message (invoice share)');
    await expect(input).toHaveValue('Existing template');
    await input.fill('Hi ');
    await page.getByRole('button', { name: 'Customer Name', exact: true }).click();
    await page.getByRole('button', { name: 'Save WhatsApp template' }).click();
    await expect(page.getByRole('alert')).toContainText('Your changes are still here');
    await expect(input).toHaveValue('Hi {customerName}');
    await page.getByRole('button', { name: 'Save WhatsApp template' }).click();
    await expect(page.getByRole('status')).toContainText('WhatsApp template saved');
    expect(body).toEqual({ whatsappInvoiceTemplate: 'Hi {customerName}' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('whatsapp-mobile.png'), fullPage: true });
    await page.getByRole('button', { name: 'Reminders', exact: true }).click();
    await page.getByRole('button', { name: 'Retry reminders' }).click();
    await expect(page.getByText('No reminders sent yet.')).toBeVisible();
  });
});

test('communications settings WhatsApp connection guards pending requests and shows QR status', async ({ page }) => {
  let posts = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/settings/bill', r => r.fulfill({ json: {} }));
  await page.route('**/api/whatsapp-web/status', r =>
    r.fulfill({
      json: {
        status: posts ? 'qr_pending' : 'disconnected',
        phoneNumber: null,
        qrDataUrl: posts ? 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' : null,
      },
    }),
  );
  await page.route('**/api/whatsapp-web/connect', async r => {
    posts++;
    await new Promise<void>(resolve => {
      release = resolve;
    });
    await r.fulfill({ json: { ok: true } });
  });
  await page.goto('/tests/e2e/fixtures/communications.html?whatsapp');
  await page.getByRole('button', { name: 'Connect WhatsApp', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Starting…', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Invoice message', exact: true })).toBeDisabled();
  await expect.poll(() => posts).toBe(1);
  release!();
  await expect(page.getByRole('img', { name: 'WhatsApp linking QR code' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel connection' })).toBeVisible();
  expect(posts).toBe(1);
});

test('broadcast composer preserves filtered selections and retries recipient loading', async ({ page }) => {
  let reads = 0;
  let sent: { recipientIds: string[]; message: string } | undefined;
  let release: (() => void) | undefined;
  await page.route('**/api/settings/bill', r => r.fulfill({ json: {} }));
  await page.route('**/api/whatsapp-web/status', r => r.fulfill({ json: { status: 'connected', phoneNumber: '000' } }));
  await page.route('**/api/customers?*', r =>
    ++reads === 1
      ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
      : r.fulfill({
          json: [
            { id: 'a', name: 'Alice', phone: '111' },
            { id: 'b', name: 'Bob', phone: '222' },
          ],
        }),
  );
  await page.route('**/api/whatsapp/broadcast', async r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: [] });
    sent = r.request().postDataJSON();
    await new Promise<void>(resolve => {
      release = resolve;
    });
    await r.fulfill({ json: { broadcastId: 'mock', totalRecipients: 2, ok: true } });
  });
  await page.goto('/tests/e2e/fixtures/communications.html?whatsapp&mobile');
  await page.getByRole('button', { name: 'Broadcast', exact: true }).click();
  await page.getByRole('button', { name: 'Select Customers', exact: true }).click();
  await page.getByRole('button', { name: 'Retry recipients' }).click();
  await page.getByLabel('Search recipients').fill('Alice');
  await page.getByRole('button', { name: 'Select visible (1)' }).click();
  await page.getByLabel('Search recipients').fill('Bob');
  await page.getByRole('button', { name: 'Select visible (1)' }).click();
  await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('Mock campaign');
  await page.getByRole('button', { name: 'Send to 2 customers' }).click();
  await expect(page.getByLabel('Message', { exact: true })).toBeDisabled();
  await expect.poll(() => sent?.recipientIds).toEqual(['a', 'b']);
  release!();
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('');
});

test('broadcast history resumes running campaigns and retries delivery reads', async ({ page }) => {
  let statusReads = 0;
  let detailReads = 0;
  let writes = 0;
  const campaign = {
    id: 'campaign',
    message: 'Demo campaign',
    recipientType: 'all_customers',
    totalRecipients: 1,
    sentCount: 0,
    failedCount: 0,
    status: 'running',
    createdAt: '2026-01-01',
    completedAt: null,
  };
  await page.route('**/api/**', r => {
    if (r.request().method() !== 'GET') writes++;
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith('/whatsapp-web/status')) return r.fulfill({ json: { status: 'connected' } });
    if (path.endsWith('/settings/bill')) return r.fulfill({ json: {} });
    if (path.endsWith('/broadcast')) return r.fulfill({ json: [campaign] });
    if (path.endsWith('/recipients'))
      return ++detailReads === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({
            json: [
              {
                id: 'recipient',
                name: 'Demo customer',
                phone: '000',
                status: 'pending',
                sent_at: null,
                error_message: null,
              },
            ],
          });
    if (path.endsWith('/broadcast/campaign'))
      return ++statusReads === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({ json: { ...campaign, status: 'completed', sentCount: 1 } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/communications.html?whatsapp&mobile');
  await page.getByRole('button', { name: 'Broadcast', exact: true }).click();
  await page.getByRole('button', { name: 'Retry campaign status' }).click();
  await expect(page.getByRole('region', { name: 'Recent campaigns' })).toContainText('completed');
  await page.getByRole('button', { name: 'View recipients' }).click();
  await page.getByRole('button', { name: 'Retry delivery details' }).click();
  await expect(page.getByRole('region', { name: 'Campaign recipients' })).toContainText('pending');
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(writes).toBe(0);
});

test('broadcast recovery validates attachments and blocks unconfirmed resubmission', async ({ page }) => {
  let writes = 0;
  await page.route('**/api/**', r => {
    const path = new URL(r.request().url()).pathname;
    if (r.request().method() === 'POST') {
      writes++;
      return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
    }
    if (path.endsWith('/whatsapp-web/status')) return r.fulfill({ json: { status: 'connected' } });
    if (path.endsWith('/settings/bill')) return r.fulfill({ json: {} });
    return r.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/communications.html?whatsapp');
  await page.getByRole('button', { name: 'Broadcast', exact: true }).click();
  await page
    .getByLabel('Campaign image')
    .setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toContainText('JPEG, PNG or WebP');
  await page.getByLabel('Campaign image').setInputFiles({
    name: 'demo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ZkAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'Remove attachment' }).click();
  await expect(page.getByRole('button', { name: 'Remove attachment' })).toHaveCount(0);
  await page.getByLabel('Message', { exact: true }).fill('Demo draft');
  await page.getByRole('button', { name: 'Send Broadcast', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('may already be sending');
  await expect(page.getByRole('button', { name: 'Send Broadcast', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Refresh campaign history' }).click();
  await expect(page.getByText('No campaigns yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enable a new send' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /I reviewed the campaign history/ }).check();
  await page.getByRole('button', { name: 'Enable a new send' }).click();
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Demo draft');
  expect(writes).toBe(1);
});

test('broadcast monitor refreshes multiple running campaigns and retains all history rows', async ({ page }) => {
  const campaigns = Array.from({ length: 6 }, (_, i) => ({
    id: `c${i}`,
    message: `Campaign ${i}`,
    status: i < 2 ? 'running' : 'completed',
    sentCount: 0,
    failedCount: 0,
    totalRecipients: 1,
  }));
  let firstReads = 0;
  let secondReads = 0;
  await page.route('**/api/**', r => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith('/whatsapp-web/status')) return r.fulfill({ json: { status: 'connected' } });
    if (path.endsWith('/settings/bill')) return r.fulfill({ json: {} });
    if (path.endsWith('/broadcast')) return r.fulfill({ json: campaigns });
    if (path.endsWith('/broadcast/c0'))
      return ++firstReads === 1
        ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
        : r.fulfill({ json: { ...campaigns[0], status: 'completed', sentCount: 1 } });
    if (path.endsWith('/broadcast/c1')) {
      secondReads++;
      return r.fulfill({ json: { ...campaigns[1], status: 'completed', sentCount: 1 } });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto('/tests/e2e/fixtures/communications.html?whatsapp');
  await page.getByRole('button', { name: 'Broadcast', exact: true }).click();
  await expect(page.getByRole('row', { name: /Campaign 1/ })).toContainText('completed');
  await expect(page.getByRole('row', { name: /Campaign 5/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retry campaign status' }).click();
  await expect(page.getByRole('row', { name: /Campaign 0/ })).toContainText('completed');
  expect(firstReads).toBe(2);
  expect(secondReads).toBeGreaterThanOrEqual(1);
});

test.describe('settings reliability batch', () => {
  const fixture = '/tests/e2e/fixtures/settings-reliability.html';
  test('billing load failure cannot save defaults; retry preserves GST coupling and pending draft', async ({
    page,
  }) => {
    let reads = 0;
    let writes = 0;
    let body: Record<string, unknown> = {};
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      if (new URL(r.request().url()).pathname === '/api/settings/bill') {
        if (r.request().method() === 'GET')
          return ++reads === 1
            ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
            : r.fulfill({
                json: {
                  showGst: true,
                  showHsnSac: true,
                  footerText: 'Existing footer',
                  billUnits: ['Box'],
                  primaryColor: '#123456',
                },
              });
        body = r.request().postDataJSON();
        writes++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: body });
      }
      return r.fulfill({ json: [] });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('Saving is unavailable');
    await expect(page.locator('.billing-preferences')).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry bill settings' }).click();
    await expect(page.locator('#settings-field-16')).toHaveValue('Existing footer');
    await page.locator('#settings-field-16').fill('Updated footer');
    await page.getByRole('switch', { name: 'GST', exact: true }).click();
    await page.locator('.billing-preferences-body > button').click();
    await expect(page.locator('#settings-field-16')).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    expect(body.showGst).toBe(false);
    expect(body.showHsnSac).toBe(false);
    expect(body.footerText).toBe('Updated footer');
    release!();
    await expect(page.getByLabel('Last notification')).toHaveText('Bill settings saved');
  });

  test('billing save failure retains edits and bank lookup failure can retry', async ({ page }) => {
    let banks = 0;
    await page.route('**/api/**', r => {
      if (r.request().method() === 'PUT') return r.fulfill({ status: 503, json: { error: 'Save unavailable' } });
      if (r.request().url().includes('/settings/bill'))
        return r.fulfill({ json: { footerText: 'Original', primaryColor: '#123456', bankAccountNumber: '123' } });
      if (r.request().url().includes('/banks'))
        return ++banks === 1 ? r.fulfill({ status: 503, json: { error: 'Unavailable' } }) : r.fulfill({ json: [] });
      return r.fulfill({ json: [] });
    });
    await page.goto(fixture);
    await page.getByRole('button', { name: 'Retry bank choices' }).click();
    await expect(page.getByText('Bank choices could not be loaded.', { exact: false })).toHaveCount(0);
    await page.locator('#settings-field-16').fill('Keep this draft');
    await page.locator('.billing-preferences-body > button').click();
    await expect(page.getByLabel('Last notification')).toContainText('Save unavailable');
    await expect(page.locator('#settings-field-16')).toHaveValue('Keep this draft');
    await expect(page.locator('#settings-field-16')).toBeEnabled();
  });

  test('backup retries load, saves drafts explicitly and recovers a failed save', async ({ page }) => {
    let reads = 0;
    let writes = 0;
    let body: Record<string, unknown> = {};
    let release: (() => void) | undefined;
    await page.route('**/api/backup/settings', async r => {
      if (r.request().method() === 'GET')
        return ++reads === 1
          ? r.fulfill({ status: 503, json: { error: 'Unavailable' } })
          : r.fulfill({
              json: {
                enabled: true,
                frequency: 'weekly',
                intervalDays: 7,
                email: 'saved@example.test',
                lastBackupAt: null,
              },
            });
      body = r.request().postDataJSON();
      writes++;
      if (writes === 1) return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      await new Promise<void>(resolve => {
        release = resolve;
      });
      return r.fulfill({ json: { ...body, ok: true, email: body.email || null } });
    });
    await page.goto(`${fixture}?backup`);
    await page.getByRole('button', { name: 'Retry backup preferences' }).click();
    await page.getByRole('combobox', { name: 'Backup frequency', exact: true }).selectOption('custom');
    await page.getByLabel('Backup interval in days').fill('12');
    await page.getByLabel('Email backup to (optional)').fill('');
    await page.getByRole('heading', { name: 'Backup preferences' }).click();
    expect(writes).toBe(0);
    await page.getByRole('button', { name: 'Save backup preferences' }).click();
    await expect(page.getByRole('alert')).toContainText('Your changes are still here');
    await expect(page.getByLabel('Backup interval in days')).toHaveValue('12');
    await page.getByRole('button', { name: 'Save backup preferences' }).click();
    await expect(page.getByRole('combobox', { name: 'Backup frequency', exact: true })).toBeDisabled();
    await expect.poll(() => writes).toBe(2);
    expect(body).toEqual({ enabled: true, frequency: 'custom', intervalDays: 12, email: '' });
    release!();
    await expect(page.getByText('Backup preferences saved.', { exact: true })).toBeVisible();
  });

  test('offline backup preferences normalize unsupported frequency and save explicit changes', async ({ page }) => {
    let body: unknown;
    await page.route('**/api/backup/settings', r => {
      if (r.request().method() === 'GET')
        return r.fulfill({
          json: { enabled: true, frequency: 'custom', intervalDays: 4, email: null, lastBackupAt: null },
        });
      body = r.request().postDataJSON();
      return r.fulfill({ json: { ...(body as object), ok: true } });
    });
    await page.goto(`${fixture}?backup&offline`);
    await expect(page.getByRole('combobox', { name: 'Backup frequency', exact: true })).toHaveValue('daily');
    await expect(page.getByRole('option', { name: 'Custom' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Save backup preferences' }).click();
    await expect(page.getByText('Backup preferences saved.', { exact: true })).toBeVisible();
    expect(body).toEqual({ enabled: true, frequency: 'daily', intervalDays: 1, email: '' });
  });
});

test('settings reliability batch waits for logo reads and rejects unreadable images before saving', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) {
      Object.assign(window, {
        finishImage: (fail: boolean) => {
          if (fail) this.dispatchEvent(new ProgressEvent('error'));
          else read.call(this, blob);
        },
      });
    };
  });
  let body: Record<string, unknown> = {};
  await page.route('**/api/**', r => {
    if (r.request().method() === 'PUT') {
      body = r.request().postDataJSON();
      return r.fulfill({ json: body });
    }
    return r.fulfill({
      json: r.request().url().includes('/settings/bill') ? { primaryColor: '#123456', logoBase64: null } : [],
    });
  });
  await page.goto('/tests/e2e/fixtures/settings-reliability.html');
  const image = {
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ZkAAAAASUVORK5CYII=',
      'base64',
    ),
  };
  await page.locator('#settings-field-1').setInputFiles(image);
  await expect(page.getByText('Reading image…')).toBeVisible();
  await expect(page.locator('.billing-preferences-body > button')).toBeDisabled();
  await page.evaluate(() => (window as unknown as { finishImage: (fail: boolean) => void }).finishImage(true));
  await expect(page.getByLabel('Last notification')).toContainText('Image could not be read');
  await expect(page.locator('.billing-preferences-body > button')).toBeEnabled();
  await page.locator('#settings-field-1').setInputFiles([]);
  await page.locator('#settings-field-1').setInputFiles(image);
  await page.evaluate(() => (window as unknown as { finishImage: (fail: boolean) => void }).finishImage(false));
  await expect(page.getByText('Reading image…')).toHaveCount(0);
  await page.locator('.billing-preferences-body > button').click();
  await expect(page.getByLabel('Last notification')).toHaveText('Bill settings saved');
  expect(body.logoBase64).toMatch(/^data:image\/png;base64,/);
});

test('settings reliability batch validates custom backup intervals and narrow layout', async ({ page }, testInfo) => {
  let writes = 0;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/backup/settings', r => {
    if (r.request().method() === 'PUT') {
      writes++;
      return r.fulfill({ json: { ...r.request().postDataJSON(), ok: true } });
    }
    return r.fulfill({
      json: { enabled: true, frequency: 'custom', intervalDays: 7, email: null, lastBackupAt: null },
    });
  });
  await page.goto('/tests/e2e/fixtures/settings-reliability.html?backup');
  await page.getByLabel('Backup interval in days').fill('366');
  await page.getByRole('button', { name: 'Save backup preferences' }).click();
  expect(writes).toBe(0);
  await page.getByLabel('Backup interval in days').fill('14');
  await page.getByRole('button', { name: 'Save backup preferences' }).click();
  await expect(page.getByText('Backup preferences saved.', { exact: true })).toBeVisible();
  expect(writes).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('backup-preferences-mobile.png'), fullPage: true });
});

test.describe('hospitality queue workflow', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-queue.html';
  const waiting = {
    id: 'guest',
    token: 'Q01',
    guest_name: 'Demo guest',
    party_size: 3,
    status: 'waiting',
    table_name: null,
  };
  const table = {
    id: 'table',
    name: 'Garden 1',
    seats: 4,
    zone: 'Garden',
    status: 'available',
    open_order_id: null,
    open_items: 0,
  };

  test('failed overview blocks actions and retries without losing the draft', async ({ page }) => {
    let fail = true;
    await page.route('**/api/hospitality/**', r => {
      if (fail) return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      return r.fulfill({
        json: r.request().url().endsWith('/queue') ? { entries: [waiting], nowServing: null } : { tables: [table] },
      });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('Actions are paused');
    await expect(page.getByRole('button', { name: 'Call next', exact: true })).toBeDisabled();
    await expect(page.getByLabel('Guest name')).toBeDisabled();
    fail = false;
    await page.getByRole('button', { name: 'Refresh queue' }).click();
    await page.getByLabel('Guest name').fill('Arrival draft');
    fail = true;
    await page.getByRole('button', { name: 'Refresh queue' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel('Guest name')).toHaveValue('Arrival draft');
    await expect(page.getByRole('button', { name: 'Call Q01', exact: true })).toBeDisabled();
  });

  test('web issue, call-next and seating preserve payloads and protect pending dialogs', async ({ page }, testInfo) => {
    let entries: (typeof waiting)[] = [];
    const writes: { path: string; body: unknown }[] = [];
    let release: (() => void) | undefined;
    await page.route('**/api/hospitality/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'POST') {
        writes.push({ path, body: r.request().postDataJSON() });
        if (path.endsWith('/queue')) entries = [waiting];
        if (path.endsWith('/call-next')) entries = [{ ...waiting, status: 'called' }];
        if (path.endsWith('/seat')) {
          await new Promise<void>(resolve => {
            release = resolve;
          });
          entries = [];
        }
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({
        json: path.endsWith('/queue')
          ? { entries, nowServing: entries.find(e => e.status === 'called')?.token || null }
          : { tables: [table, { ...table, id: 'busy', name: 'Occupied table', status: 'occupied' }] },
      });
    });
    await page.goto(fixture);
    await page.getByLabel('Guest name').fill('Demo guest');
    await page.getByLabel('Party size').fill('3');
    await page.getByRole('button', { name: 'Issue token', exact: true }).click();
    await expect(page.getByLabel('Guest name')).toHaveValue('');
    await page.getByRole('button', { name: 'Call next', exact: true }).click();
    await page.getByRole('button', { name: 'Seat Q01' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: /Occupied table/ })).toHaveCount(0);
    await dialog.getByRole('button', { name: /Garden 1/ }).click();
    await expect(dialog.getByRole('button', { name: /Garden 1/ })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes.length).toBe(3);
    expect(writes[0].body).toEqual({ guestName: 'Demo guest', partySize: 3 });
    expect(writes[2].body).toEqual({ tableId: 'table' });
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('No guests have been called.')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('queue-web.png'), fullPage: true });
  });

  test('mobile list navigation, no-show and leave retain server order and actions', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let entries = [
      { ...waiting, status: 'called' },
      { ...waiting, id: 'second', token: 'Q02', guest_name: 'Next guest' },
    ];
    const writes: string[] = [];
    await page.route('**/api/hospitality/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'POST') {
        writes.push(path);
        entries = path.endsWith('/no-show')
          ? entries.filter(e => e.id !== 'guest')
          : entries.filter(e => e.id !== 'second');
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: path.endsWith('/queue') ? { entries, nowServing: 'Q01' } : { tables: [table] } });
    });
    await page.goto(`${fixture}?mobile&dark`);
    await expect(page.locator('.queue-mobile')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mark Q01 no-show' }).click();
    await expect(page.getByText('No guests have been called.')).toBeVisible();
    await page.getByRole('button', { name: 'Waiting (1)', exact: true }).click();
    await expect(page.getByText('Position 1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('queue-mobile.png'), fullPage: true });
    await page.getByRole('button', { name: 'Remove Q02 from queue' }).click();
    await expect(page.getByText('No guests are waiting.')).toBeVisible();
    expect(writes).toEqual(['/api/hospitality/queue/guest/no-show', '/api/hospitality/queue/second/leave']);
  });

  test('desktop failed token creation keeps draft; failed post-success refresh retries reads only', async ({
    page,
  }, testInfo) => {
    let writes = 0;
    let refreshFail = false;
    await page.route('**/api/hospitality/**', r => {
      if (r.request().method() === 'POST') {
        writes++;
        if (writes === 1) return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
        refreshFail = true;
        return r.fulfill({ json: { ok: true } });
      }
      if (refreshFail) return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      return r.fulfill({
        json: r.request().url().endsWith('/queue')
          ? { entries: writes > 1 ? [waiting] : [], nowServing: null }
          : { tables: [] },
      });
    });
    await page.goto(`${fixture}?desktop`);
    await expect(page.locator('.queue-desktop')).toBeVisible();
    await page.getByLabel('Guest name').fill('Preserved guest');
    await page.getByRole('button', { name: 'Issue token', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('could not be confirmed');
    await expect(page.getByLabel('Guest name')).toHaveValue('Preserved guest');
    await page.getByRole('button', { name: 'Issue token', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Actions are paused');
    await expect(page.getByLabel('Guest name')).toHaveValue('');
    refreshFail = false;
    await page.getByRole('button', { name: 'Refresh queue' }).click();
    await expect(page.getByRole('button', { name: 'Call Q01', exact: true })).toBeEnabled();
    expect(writes).toBe(2);
    await page.screenshot({ path: testInfo.outputPath('queue-desktop.png'), fullPage: true });
  });

  test('seating dialog refreshes table and guest availability before a selection', async ({ page }) => {
    let currentEntries = [{ ...waiting, status: 'called' }];
    let currentTables = [table];
    await page.route('**/api/hospitality/**', r =>
      r.fulfill({
        json: r.request().url().endsWith('/queue')
          ? { entries: currentEntries, nowServing: 'Q01' }
          : { tables: currentTables },
      }),
    );
    await page.goto(fixture);
    await page.getByRole('button', { name: 'Seat Q01' }).click();
    currentTables = [];
    await expect(page.getByRole('dialog').getByText('No free tables.')).toBeVisible({ timeout: 10000 });
    currentEntries = [];
    await expect(page.getByRole('dialog').getByText(/no longer in the called queue/)).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test('hospitality queue workflow direct call and failed seating remain recoverable', async ({ page }) => {
  let status = 'waiting';
  let calls = 0;
  let seats = 0;
  await page.route('**/api/hospitality/**', r => {
    const path = new URL(r.request().url()).pathname;
    if (r.request().method() === 'POST') {
      if (path.endsWith('/call')) {
        calls++;
        status = 'called';
        return r.fulfill({ json: { ok: true } });
      }
      seats++;
      return r.fulfill({ status: 409, json: { error: 'Table is no longer available' } });
    }
    return r.fulfill({
      json: path.endsWith('/queue')
        ? {
            entries: [{ id: 'guest', token: 'Q01', guest_name: 'Guest', party_size: 2, status, table_name: null }],
            nowServing: status === 'called' ? 'Q01' : null,
          }
        : { tables: seats ? [] : [{ id: 'table', name: 'T1', seats: 4, zone: '', status: 'available' }] },
    });
  });
  await page.goto('/tests/e2e/fixtures/hospitality-queue.html');
  await page.getByRole('button', { name: 'Call Q01', exact: true }).click();
  await page.getByRole('button', { name: 'Seat Q01' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /T1/ }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('could not be confirmed');
  await expect(page.getByRole('dialog').getByText('No free tables.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect(calls).toBe(1);
  expect(seats).toBe(1);
});

test.describe('hospitality floor order batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-floor.html';
  const table = {
    id: 't1',
    name: 'Garden 1',
    seats: 4,
    zone: 'Garden',
    status: 'available',
    open_order_id: null,
    open_items: 0,
  };
  const menu = {
    categories: [{ id: 'c', name: 'Meals' }],
    items: [
      {
        id: 'dish',
        category_id: 'c',
        name: 'Lunch',
        description: 'Lunch plate',
        price: 100,
        available: true,
        modifierGroups: [
          {
            id: 'g',
            name: 'Sides',
            required: true,
            maxSelect: 2,
            modifiers: [
              { id: 'a', name: 'Salad', price_delta: 10 },
              { id: 'b', name: 'Soup', price_delta: 20 },
            ],
          },
        ],
      },
    ],
  };
  const base = {
    order: { id: 'o1', table_id: 't1', status: 'open' },
    table: { ...table, status: 'occupied' },
    items: [] as object[],
    subtotal: 0,
    discount_value: 0,
    total: 0,
  };

  test('admin opens, retries menu without reopening, adds modifiers, bills and closes', async ({ page }, testInfo) => {
    let opened = 0;
    let menus = 0;
    let body: Record<string, unknown> = {};
    let detail = structuredClone(base);
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/tables')) return r.fulfill({ json: { tables: [table] } });
      if (path.endsWith('/open')) {
        opened++;
        return r.fulfill({ json: detail });
      }
      if (path.endsWith('/menu'))
        return ++menus === 1 ? r.fulfill({ status: 503, json: { error: 'Unavailable' } }) : r.fulfill({ json: menu });
      if (path.endsWith('/items')) {
        body = r.request().postDataJSON();
        await new Promise<void>(resolve => {
          release = resolve;
        });
        detail = {
          ...detail,
          items: [
            {
              id: 'i',
              name: 'Lunch',
              qty: 2,
              unit_price: 100,
              notes: 'Less salt',
              kitchen_status: 'queued',
              modifiers: [{ name: 'Soup', price_delta: 20 }],
              lineTotal: 240,
            },
          ],
          total: 240,
          subtotal: 240,
        };
        return r.fulfill({ json: detail });
      }
      if (path.endsWith('/bill')) {
        detail = {
          ...detail,
          order: { ...detail.order, status: 'billed' },
          table: { ...detail.table, status: 'billing' },
        };
        return r.fulfill({ json: detail });
      }
      return r.fulfill({ json: { ok: true } });
    });
    await page.goto(fixture);
    await page.getByRole('button', { name: /Garden 1.*4 seats/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Retry menu' }).click();
    expect(opened).toBe(1);
    await dialog.getByRole('button', { name: /Lunch.*100/ }).click();
    await dialog.getByLabel(/Salad/).check();
    await dialog.getByLabel(/Soup/).check();
    await dialog.getByLabel(/Salad/).uncheck();
    await expect(dialog.getByLabel(/Soup/)).toBeChecked();
    await dialog.getByLabel('Qty', { exact: true }).fill('2');
    await dialog.getByLabel('Special note').fill('Less salt');
    await dialog.getByRole('button', { name: 'Send to kitchen' }).click();
    await expect(dialog.getByRole('button', { name: 'Send to kitchen' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => body.modifierIds).toEqual(['b']);
    expect(body.qty).toBe(2);
    expect(body.notes).toBe('Less salt');
    release!();
    await dialog.getByRole('button', { name: 'Bill table', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Payment done' })).toBeVisible();
    await expect(dialog.getByText('4 seats · billing')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Lunch.*100/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('table-order-web.png'), fullPage: true });
    await dialog.getByRole('button', { name: 'Payment done' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('waiter cannot manage tables or mark payment; failed bill remains visible', async ({ page }) => {
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/tables')) return r.fulfill({ json: { tables: [table] } });
      if (path.endsWith('/open'))
        return r.fulfill({
          json: {
            ...base,
            items: [{ id: 'i', name: 'Lunch', qty: 1, modifiers: [], kitchen_status: 'cooking', lineTotal: 100 }],
            total: 100,
          },
        });
      if (path.endsWith('/menu')) return r.fulfill({ json: menu });
      if (path.endsWith('/bill')) return r.fulfill({ status: 503, json: { error: 'Bill unavailable' } });
      return r.fulfill({ json: {} });
    });
    await page.goto(`${fixture}?waiter&mobile`);
    await expect(page.getByRole('button', { name: 'Add table', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: /Garden 1.*4 seats/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Payment done' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Bill table' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Bill unavailable');
    await expect(dialog.getByText('1× Lunch')).toBeVisible();
  });

  test('table editor retains failed drafts and protects pending save from Escape', async ({ page }) => {
    let writes = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'POST') {
        writes++;
        if (writes === 1) return r.fulfill({ status: 503, json: { error: 'Save failed' } });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: { tables: [table] } });
    });
    await page.goto(fixture);
    await page.getByRole('button', { name: 'Add table', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name / number').fill('Window');
    await dialog.getByRole('button', { name: 'Save table' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Save failed');
    await expect(dialog.getByLabel('Name / number')).toHaveValue('Window');
    await dialog.getByRole('button', { name: 'Save table' }).click();
    await expect(dialog.getByLabel('Name / number')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
  });
});

test('hospitality floor order batch removes queued items and confirms cancellation', async ({ page }) => {
  let removed = 0;
  let cancelled = 0;
  const table = { id: 't', name: 'T1', seats: 2, zone: 'Main', status: 'occupied', open_order_id: 'o', open_items: 1 };
  let detail = {
    order: { id: 'o', table_id: 't', status: 'open' },
    table,
    items: [{ id: 'i', name: 'Tea', qty: 1, unit_price: 20, kitchen_status: 'queued', modifiers: [], lineTotal: 20 }],
    total: 20,
  };
  await page.route('**/api/**', r => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith('/tables')) return r.fulfill({ json: { tables: [table] } });
    if (path.endsWith('/open')) return r.fulfill({ json: detail });
    if (path.endsWith('/menu')) return r.fulfill({ json: { categories: [], items: [] } });
    if (r.request().method() === 'DELETE') {
      removed++;
      detail = { ...detail, items: [], total: 0 };
      return r.fulfill({ json: detail });
    }
    if (path.endsWith('/cancel')) {
      cancelled++;
      return r.fulfill({ json: { ok: true } });
    }
    return r.fulfill({ json: {} });
  });
  await page.goto('/tests/e2e/fixtures/hospitality-floor.html');
  await page.getByRole('button', { name: /T1.*2 seats/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Tea' }).click();
  await expect(page.getByText('No items yet')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Cancel order?' })
    .getByRole('button', { name: 'Cancel order', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(removed).toBe(1);
  expect(cancelled).toBe(1);
});

test.describe('hospitality ticket service batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-tickets.html';
  const ticket = {
    id: 'i1',
    table_name: 'Garden 2',
    name: 'Lunch plate',
    qty: 2,
    kitchen_status: 'queued',
    notes: 'No chilli',
    modifiers: [{ name: 'Salad' }],
    waiter_name: 'Sam',
    fired_at: '2026-12-18T12:00:00Z',
  };
  test('kitchen transitions once per action and recovers from write and refresh errors', async ({ page }, testInfo) => {
    let status = 'queued';
    let writes = 0;
    let failWrite = true;
    let failRead = true;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'PATCH') {
        writes++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        if (failWrite) return r.fulfill({ status: 500, json: { error: 'Kitchen unavailable' } });
        status = r.request().postDataJSON().status;
        return r.fulfill({ json: { ok: true } });
      }
      if (failRead) return r.fulfill({ status: 500, json: { error: 'Connection interrupted' } });
      return r.fulfill({ json: { tickets: status === 'served' ? [] : [{ ...ticket, kitchen_status: status }] } });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('could not be refreshed');
    failRead = false;
    await page.getByRole('button', { name: 'Refresh tickets' }).click();
    await expect(page.getByText('Note: No chilli')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('kitchen-web.png'), fullPage: true });
    const start = page.getByRole('button', { name: 'Start preparing' });
    await start.click();
    await expect(start).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(page.getByRole('alert')).toContainText('Check the refreshed state');
    await expect(start).toBeEnabled();
    failWrite = false;
    await start.click();
    await expect.poll(() => writes).toBe(2);
    release!();
    const ready = page.getByRole('button', { name: 'Mark ready' });
    await expect(ready).toBeEnabled();
    await ready.click();
    await expect.poll(() => writes).toBe(3);
    failRead = true;
    release!();
    await expect(page.getByRole('alert')).toContainText('could not be refreshed');
    await expect(ready).toBeDisabled();
    failRead = false;
    await page.getByRole('button', { name: 'Refresh tickets' }).click();
    await page.getByRole('button', { name: 'Mark served' }).click();
    await expect.poll(() => writes).toBe(4);
    release!();
    await expect(page.getByRole('article')).toHaveCount(0);
  });

  test('mobile stage navigation preserves parcel handover, search and narrow layout', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let handed = false;
    await page.route('**/api/**', r => {
      if (r.request().method() === 'PATCH') {
        expect(r.request().postDataJSON()).toEqual({ status: 'served' });
        handed = true;
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({
        json: {
          tickets: handed ? [] : [{ ...ticket, label: 'Pickup 12', order_type: 'parcel', kitchen_status: 'ready' }],
        },
      });
    });
    await page.goto(`${fixture}?mobile&dark`);
    await page.getByRole('button', { name: 'Ready (1)', exact: true }).click();
    await expect(page.getByRole('article')).toContainText('Pickup 12');
    await page.getByRole('searchbox').fill('missing');
    await expect(page.getByText('No matching tickets')).toBeVisible();
    await page.getByRole('searchbox').fill('Lunch');
    await page.screenshot({ path: testInfo.outputPath('kitchen-mobile.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Handed over' }).click();
    await expect(page.getByRole('article')).toHaveCount(0);
  });

  const tables = [
    { id: 't1', name: 'Garden 2', zone: 'Garden', seats: 4, status: 'occupied', open_items: 2 },
    { id: 't2', name: 'Garden 10', zone: 'Garden', seats: 2, status: 'billing', open_items: 1 },
    { id: 't3', name: 'Hall 1', zone: 'Hall', seats: 2, status: 'cleaning', open_items: 0 },
  ];
  test('desktop service confirms exact tables and guards pending bulk cancellation', async ({ page }, testInfo) => {
    let writes = 0;
    let release: (() => void) | undefined;
    let failed = true;
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'POST') {
        writes++;
        expect(r.request().postDataJSON()).toEqual({ tableIds: ['t1'] });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return failed
          ? r.fulfill({ status: 500, json: { error: 'Cancellation unavailable' } })
          : r.fulfill({ json: { cancelled: 1, errors: [] } });
      }
      return r.fulfill({ json: { tables } });
    });
    await page.goto(`${fixture}?service&desktop`);
    await page.getByRole('button', { name: 'Select to cancel' }).click();
    await page.getByRole('checkbox', { name: 'Select Garden 2', exact: true }).check();
    await expect(page.getByRole('checkbox', { name: 'Select Hall 1' })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath('service-desktop.png'), fullPage: true });
    await page.getByRole('button', { name: 'Cancel selected (1)' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Garden 2');
    await expect(dialog).not.toContainText('Garden 10');
    await dialog.getByRole('button', { name: 'Cancel orders' }).click();
    await expect(dialog.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Check the refreshed state');
    failed = false;
    await dialog.getByRole('button', { name: 'Cancel orders' }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Notice')).toContainText('Cancelled 1');
  });

  test('waiter has search and cleaning filters without admin cancellation', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/**', r => r.fulfill({ json: { tables } }));
    await page.goto(`${fixture}?service&mobile&waiter`);
    await expect(page.getByRole('heading', { name: 'Table service' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Select to cancel' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cleaning', exact: true }).click();
    await expect(page.getByRole('button', { name: /Hall 1 cleaning/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Garden 2 occupied/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await page.getByRole('searchbox').fill('Garden');
    await expect(page.getByRole('button', { name: /Hall 1 cleaning/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('service-mobile.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('hospitality parcel batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-parcels.html';
  const parcel = {
    id: 'p1',
    status: 'open',
    customer_name: 'Maya',
    customer_phone: '',
    token: 'P1',
    item_count: 0,
    total: 0,
    label: 'Pickup 1',
  };
  const base = {
    order: { id: 'p1', status: 'open', token: 'P1', customer_name: 'Maya' },
    label: 'Pickup 1',
    items: [] as object[],
    total: 0,
    subtotal: 0,
    discount_value: 0,
  };
  const menu = {
    categories: [{ id: 'c', name: 'Meals' }],
    items: [
      {
        id: 'dish',
        category_id: 'c',
        name: 'Lunch',
        price: 100,
        available: true,
        modifierGroups: [
          {
            id: 'g',
            name: 'Side',
            required: true,
            maxSelect: 1,
            modifiers: [{ id: 'salad', name: 'Salad', price_delta: 10 }],
          },
        ],
      },
    ],
  };
  test('creation preserves drafts on failure and item billing payment flow guards pending actions', async ({
    page,
  }, testInfo) => {
    let created = false;
    let failCreate = true;
    let writes = 0;
    let release: (() => void) | undefined;
    let detail = structuredClone(base);
    let paid = false;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/parcels') && r.request().method() === 'POST') {
        writes++;
        expect(r.request().postDataJSON()).toEqual({ customerName: 'Maya', customerPhone: '' });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        if (failCreate) return r.fulfill({ status: 500, json: { error: 'Create unavailable' } });
        created = true;
        return r.fulfill({ json: detail });
      }
      if (path.endsWith('/parcels'))
        return r.fulfill({ json: { parcels: created && !paid ? [{ ...parcel, status: detail.order.status }] : [] } });
      if (path.endsWith('/menu')) return r.fulfill({ json: menu });
      if (path.endsWith('/items')) {
        writes++;
        expect(r.request().postDataJSON()).toEqual({
          menuItemId: 'dish',
          qty: 2,
          notes: 'Pack separately',
          modifierIds: ['salad'],
        });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        detail = {
          ...detail,
          items: [
            {
              id: 'i1',
              name: 'Lunch',
              qty: 2,
              lineTotal: 220,
              kitchen_status: 'queued',
              modifiers: [{ name: 'Salad' }],
            },
          ],
          total: 220,
        };
        return r.fulfill({ json: detail });
      }
      if (path.endsWith('/bill')) {
        detail = { ...detail, order: { ...detail.order, status: 'billed' } };
        return r.fulfill({ json: detail });
      }
      if (path.endsWith('/close')) {
        paid = true;
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: detail });
    });
    await page.goto(fixture);
    await page.getByRole('button', { name: 'New parcel', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Guest name' }).fill('Maya');
    await dialog.getByRole('button', { name: 'Start parcel' }).click();
    await expect(dialog.getByRole('button', { name: 'Start parcel' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Create unavailable');
    await expect(dialog.getByRole('textbox', { name: 'Guest name' })).toHaveValue('Maya');
    failCreate = false;
    await dialog.getByRole('button', { name: 'Start parcel' }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: /Lunch ₹100/ }).click();
    await dialog.getByRole('button', { name: 'Add to parcel' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Choose Side');
    await dialog.getByRole('button', { name: 'Salad +₹10' }).click();
    await dialog.getByRole('spinbutton', { name: 'Qty' }).fill('2');
    await dialog.getByRole('textbox', { name: 'Kitchen notes' }).fill('Pack separately');
    await dialog.getByRole('button', { name: 'Add to parcel' }).click();
    await expect(dialog.getByRole('button', { name: 'Add to parcel' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(3);
    release!();
    await expect(dialog).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('parcels-web.png'), fullPage: true });
    await page.getByRole('button', { name: 'Bill', exact: true }).click();
    await expect(page.getByRole('button', { name: /Lunch ₹100/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Payment done' }).click();
    await expect(page.getByText('No open parcels')).toBeVisible();
  });

  test('mobile detail retries reads, returns to list and preserves waiter restrictions', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let fail = true;
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/parcels')) return r.fulfill({ json: { parcels: [parcel] } });
      if (path.endsWith('/menu')) return r.fulfill({ json: menu });
      if (fail) return r.fulfill({ status: 500, json: { error: 'Order unavailable' } });
      return r.fulfill({
        json: {
          ...base,
          items: [{ id: 'i', name: 'Tea', qty: 1, lineTotal: 20, kitchen_status: 'queued', modifiers: [] }],
        },
      });
    });
    await page.goto(`${fixture}?mobile&waiter&dark`);
    await page.getByRole('button', { name: /Pickup 1 open/ }).click();
    await expect(page.getByRole('alert')).toContainText('Order unavailable');
    fail = false;
    await page.getByRole('button', { name: 'Retry parcel' }).click();
    await expect(page.getByText('1× Tea')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Payment done' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Select to cancel' })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('parcels-mobile.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Back to parcels' }).click();
    await expect(page.getByRole('button', { name: /Pickup 1 open/ })).toBeVisible();
    await page.getByRole('searchbox').fill('missing');
    await expect(page.getByText('No matching parcels')).toBeVisible();
  });

  test('desktop bulk cancellation confirms selection and reports partial failure', async ({ page }, testInfo) => {
    let writes = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'POST') {
        expect(r.request().postDataJSON()).toEqual({ orderIds: ['p1'] });
        writes++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: { cancelled: 0, errors: ['p1 unavailable'] } });
      }
      return r.fulfill({ json: { parcels: [parcel] } });
    });
    await page.goto(`${fixture}?desktop`);
    await page.getByRole('button', { name: 'Select to cancel' }).click();
    await page.getByRole('checkbox', { name: 'Select Pickup 1' }).check();
    await page.screenshot({ path: testInfo.outputPath('parcels-desktop.png'), fullPage: true });
    await page.getByRole('button', { name: 'Cancel selected (1)' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Pickup 1');
    await dialog.getByRole('button', { name: 'Cancel selected', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Notice')).toContainText('Cancelled 0; 1 failed');
  });
});

test('hospitality parcel batch recovers failed billing, removes queued items and cancels an empty order', async ({
  page,
}) => {
  let detail = {
    order: { id: 'p', status: 'open', token: 'P2' },
    label: 'Pickup 2',
    items: [{ id: 'i', name: 'Tea', qty: 1, lineTotal: 20, kitchen_status: 'queued', modifiers: [] }],
    total: 20,
  };
  let cancelled = false;
  let removed = 0;
  let detailReads = 0;
  await page.route('**/api/**', r => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith('/parcels'))
      return r.fulfill({
        json: {
          parcels: cancelled
            ? []
            : [
                {
                  id: 'p',
                  label: 'Pickup 2',
                  status: 'open',
                  customer_name: '',
                  customer_phone: '',
                  item_count: detail.items.length,
                  total: detail.total,
                },
              ],
        },
      });
    if (path.endsWith('/menu')) return r.fulfill({ json: { categories: [], items: [] } });
    if (path.endsWith('/bill')) return r.fulfill({ status: 500, json: { error: 'Billing unavailable' } });
    if (r.request().method() === 'DELETE') {
      removed++;
      detail = { ...detail, items: [], total: 0 };
      return r.fulfill({ json: detail });
    }
    if (path.endsWith('/cancel')) {
      cancelled = true;
      return r.fulfill({ json: { ok: true } });
    }
    detailReads++;
    return r.fulfill({ json: detail });
  });
  await page.goto('/tests/e2e/fixtures/hospitality-parcels.html?waiter');
  await page.getByRole('button', { name: /Pickup 2 open/ }).click();
  await page.getByRole('button', { name: 'Bill', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Billing unavailable');
  await expect.poll(() => detailReads).toBe(2);
  await page.getByRole('button', { name: 'Remove Tea' }).click();
  expect(removed).toBe(1);
  await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel order', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('No open parcels')).toBeVisible();
});

test.describe('hospitality menu batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-menu.html';
  const category = { id: 'c', name: 'Meals', sort_order: 0 };
  const group = {
    id: 'g',
    name: 'Sides',
    required: false,
    max_select: 2,
    modifiers: [{ id: 'm', name: 'Salad', price_delta: 10 }],
  };
  const dish = {
    id: 'i',
    name: 'Lunch',
    category_id: 'c',
    price: 100,
    member_price: 90,
    description: 'Daily plate',
    available: true,
    modifierGroups: [{ id: 'g', name: 'Sides' }],
  };
  test('catalog retry, search and availability preserve edit payloads and failed drafts', async ({
    page,
  }, testInfo) => {
    let failedRead = true;
    let failedWrite = true;
    let writes = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'PUT') {
        writes++;
        expect(r.request().postDataJSON()).toEqual({
          name: 'Lunch special',
          categoryId: 'c',
          price: 0,
          memberPrice: null,
          description: 'Daily plate',
          available: false,
          modifierGroupIds: ['g'],
        });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return failedWrite
          ? r.fulfill({ status: 500, json: { error: 'Save unavailable' } })
          : r.fulfill({ json: { item: {} } });
      }
      if (failedRead) return r.fulfill({ status: 500, json: { error: 'Catalog unavailable' } });
      if (path.endsWith('/menu-categories')) return r.fulfill({ json: { categories: [category] } });
      if (path.endsWith('/modifier-groups')) return r.fulfill({ json: { groups: [group] } });
      return r.fulfill({
        json: { categories: [category], items: [dish, { ...dish, id: 'off', name: 'Soup', available: false }] },
      });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('Catalog could not be refreshed');
    await expect(page.getByRole('button', { name: 'Add dish', exact: true })).toBeDisabled();
    failedRead = false;
    await page.getByRole('button', { name: 'Retry catalog' }).click();
    await page.getByRole('searchbox', { name: 'Search dishes' }).fill('Daily');
    await page.getByRole('combobox', { name: 'Availability' }).selectOption('off');
    await expect(page.getByRole('button', { name: 'Edit dish Lunch' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit dish Soup' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Availability' }).selectOption('all');
    await page.screenshot({ path: testInfo.outputPath('menu-web.png'), fullPage: true });
    await page.getByRole('button', { name: 'Edit dish Lunch' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Lunch special');
    await dialog.getByRole('textbox', { name: 'Price (₹)', exact: true }).fill('');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('valid price');
    expect(writes).toBe(0);
    await dialog.getByRole('textbox', { name: 'Price (₹)', exact: true }).fill('0');
    await dialog.getByRole('textbox', { name: 'Member price (₹, optional)' }).fill('');
    await dialog.getByRole('checkbox', { name: 'Available on menu' }).uncheck();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Save unavailable');
    await expect(dialog.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Lunch special');
    failedWrite = false;
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
  });

  test('mobile category creation and deletion recover the selected category', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let categories = [category];
    let deleted = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'POST') {
        expect(r.request().postDataJSON()).toEqual({ name: 'Drinks', sortOrder: 2 });
        categories.push({ id: 'd', name: 'Drinks', sort_order: 2 });
        return r.fulfill({ json: { category: {} } });
      }
      if (r.request().method() === 'DELETE') {
        deleted++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        categories = categories.filter(c => c.id !== 'd');
        return r.fulfill({ json: { ok: true } });
      }
      if (path.endsWith('/menu-categories')) return r.fulfill({ json: { categories } });
      if (path.endsWith('/modifier-groups')) return r.fulfill({ json: { groups: [] } });
      return r.fulfill({ json: { categories, items: [dish] } });
    });
    await page.goto(`${fixture}?mobile&dark`);
    await page.getByText('Browse and manage categories').click();
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Drinks');
    await dialog.getByRole('textbox', { name: 'Sort order' }).fill('2.5');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('whole number');
    await dialog.getByRole('textbox', { name: 'Sort order' }).fill('2');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByText('Browse and manage categories').click();
    await page.getByRole('button', { name: 'Drinks', exact: true }).click();
    await page.getByRole('button', { name: 'Delete category Drinks' }).click();
    await expect(dialog).toContainText('and its items');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => deleted).toBe(1);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /All dishes/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('menu-mobile.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('desktop modifier groups and options validate numbers and keep signed price adjustments', async ({
    page,
  }, testInfo) => {
    const payloads: object[] = [];
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() !== 'GET') {
        payloads.push(r.request().postDataJSON());
        return r.fulfill({ json: { ok: true } });
      }
      if (path.endsWith('/menu-categories')) return r.fulfill({ json: { categories: [category] } });
      if (path.endsWith('/modifier-groups')) return r.fulfill({ json: { groups: [group] } });
      return r.fulfill({ json: { categories: [category], items: [dish] } });
    });
    await page.goto(`${fixture}?desktop`);
    await page.getByRole('button', { name: 'Modifiers', exact: true }).click();
    await page.getByRole('button', { name: 'Edit group Sides' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Max select' }).fill('0');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('at least 1');
    await dialog.getByRole('textbox', { name: 'Max select' }).fill('1');
    await dialog.getByRole('checkbox', { name: 'Required', exact: true }).check();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(payloads[0]).toEqual({ name: 'Sides', required: true, maxSelect: 1 });
    await page.getByRole('button', { name: 'Edit option Salad' }).click();
    await dialog.getByRole('textbox', { name: 'Price delta (₹)' }).fill('invalid');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('valid price delta');
    await dialog.getByRole('textbox', { name: 'Price delta (₹)' }).fill('-5');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(payloads[1]).toEqual({ name: 'Salad', priceDelta: -5 });
    await page.screenshot({ path: testInfo.outputPath('menu-desktop.png'), fullPage: true });
  });
});

test('hospitality menu batch import guards pending close and flags an uncertain result', async ({ page }) => {
  let writes = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/**', async r => {
    const path = new URL(r.request().url()).pathname;
    if (r.request().method() === 'POST' && path.endsWith('/menu-items/batch')) {
      writes++;
      await new Promise<void>(resolve => {
        release = resolve;
      });
      return r.fulfill({ status: 500, json: { error: 'Connection lost' } });
    }
    if (path.endsWith('/menu-categories')) return r.fulfill({ json: { categories: [] } });
    if (path.endsWith('/modifier-groups')) return r.fulfill({ json: { groups: [] } });
    return r.fulfill({ json: { items: [], categories: [] } });
  });
  await page.goto('/tests/e2e/fixtures/hospitality-menu.html');
  await page.getByRole('button', { name: 'Import dishes', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'menu.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('category,name,price\nMeals,Tea,20\n'),
  });
  await page.getByRole('button', { name: 'Import 1 dishes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Importing...' })).toBeDisabled();
  await page.getByRole('button', { name: 'Close import' }).click();
  await expect(page.getByRole('heading', { name: 'Import dishes from CSV / Excel' })).toBeVisible();
  await expect.poll(() => writes).toBe(1);
  release!();
  await expect(page.getByText('Import result could not be confirmed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import dishes from CSV / Excel' })).toHaveCount(0);
});

test.describe('hospitality membership batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-members.html';
  const plan = {
    id: 'p',
    name: 'Regular',
    period: 'monthly',
    fee: 100,
    discount_percent: 10,
    use_member_prices: false,
    active: true,
  };
  const member = {
    id: 'm',
    name: 'Maya',
    phone: '9999999999',
    plan_id: 'p',
    plan_name: 'Regular',
    status: 'active',
    valid_until: '2027-02-01',
    valid_from: '2027-01-01',
    currently_active: true,
  };
  test('plan load recovery, validation and pending edits retain failed drafts', async ({ page }, testInfo) => {
    let failRead = true;
    let failWrite = true;
    let writes = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'PUT') {
        writes++;
        expect(r.request().postDataJSON()).toEqual({
          name: 'Regular plus',
          period: 'yearly',
          fee: 0,
          discountPercent: 15,
          useMemberPrices: true,
          active: false,
        });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return failWrite
          ? r.fulfill({ status: 500, json: { error: 'Plan save unavailable' } })
          : r.fulfill({ json: { plan: {} } });
      }
      if (failRead) return r.fulfill({ status: 500, json: { error: 'Connection unavailable' } });
      return r.fulfill({ json: path.endsWith('/membership-plans') ? { plans: [plan] } : { members: [member] } });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('could not be refreshed');
    await expect(page.getByRole('button', { name: 'Plans', exact: true })).toBeDisabled();
    failRead = false;
    await page.getByRole('button', { name: 'Retry memberships' }).click();
    await page.getByRole('button', { name: 'Plans', exact: true }).click();
    await page.screenshot({ path: testInfo.outputPath('membership-web.png'), fullPage: true });
    await page.getByRole('button', { name: 'Edit plan Regular' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Regular plus');
    await dialog.getByRole('textbox', { name: 'Fee (₹)' }).fill('');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('valid fee');
    await dialog.getByRole('textbox', { name: 'Fee (₹)' }).fill('0');
    await dialog.getByRole('textbox', { name: 'Discount %' }).fill('101');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('0–100');
    await dialog.getByRole('textbox', { name: 'Discount %' }).fill('15');
    await dialog.getByRole('combobox', { name: 'Period' }).selectOption('yearly');
    await dialog.getByRole('checkbox', { name: 'Use member prices on dishes (when set)' }).check();
    await dialog.getByRole('checkbox', { name: 'Active', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Plan save unavailable');
    await expect(dialog.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Regular plus');
    failWrite = false;
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
  });

  test('mobile enrollment, status edits and server-validity filters preserve payloads', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let members: object[] = [member, { ...member, id: 'inactive', name: 'Ravi', currently_active: false }];
    const bodies: object[] = [];
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() !== 'GET') {
        bodies.push(r.request().postDataJSON());
        if (r.request().method() === 'POST') members.push({ ...member, id: 'new', name: 'Asha', phone: '8888888888' });
        return r.fulfill({ json: { member: {} } });
      }
      return r.fulfill({ json: path.endsWith('/membership-plans') ? { plans: [plan] } : { members } });
    });
    await page.goto(`${fixture}?mobile&dark`);
    await page.getByRole('combobox', { name: 'Membership status' }).selectOption('not-current');
    await expect(page.getByRole('button', { name: 'Edit member Ravi' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit member Maya' })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Membership status' }).selectOption('all');
    await page.getByRole('searchbox', { name: 'Search members' }).fill('regular');
    await page.screenshot({ path: testInfo.outputPath('membership-mobile.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Add member', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Asha');
    await dialog.getByRole('textbox', { name: 'Phone', exact: true }).fill('8888888888');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(bodies[0]).toEqual({ name: 'Asha', phone: '8888888888', planId: 'p' });
    await page.getByRole('button', { name: 'Edit member Asha' }).click();
    await dialog.getByRole('combobox', { name: 'Status', exact: true }).selectOption('cancelled');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(bodies[1]).toEqual({ name: 'Asha', phone: '8888888888', planId: 'p', status: 'cancelled' });
  });

  test('desktop renewal requires confirmation, guards pending work and blocks immediate uncertain retry', async ({
    page,
  }, testInfo) => {
    let renewals = 0;
    let release: (() => void) | undefined;
    let fail = true;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/renew')) {
        renewals++;
        expect(r.request().postDataJSON()).toEqual({});
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return fail
          ? r.fulfill({ status: 500, json: { error: 'Renewal response lost' } })
          : r.fulfill({ json: { member } });
      }
      return r.fulfill({ json: path.endsWith('/membership-plans') ? { plans: [plan] } : { members: [member] } });
    });
    await page.goto(`${fixture}?desktop`);
    await expect(page.getByRole('button', { name: 'Renew Maya' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('membership-desktop.png'), fullPage: true });
    await page.getByRole('button', { name: 'Renew Maya' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('2027-02-01');
    expect(renewals).toBe(0);
    await dialog.getByRole('button', { name: 'Renew membership', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Renew membership', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => renewals).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Renewal response lost');
    await expect(dialog.getByRole('button', { name: 'Renew membership', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: 'Renew Maya' }).click();
    await dialog.getByRole('button', { name: 'Renew membership', exact: true }).click();
    await expect.poll(() => renewals).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Notice')).toHaveText('Membership renewed');
  });

  test('plan deletion keeps a single managed dialog and surfaces server rejection', async ({ page }) => {
    let fail = true;
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'DELETE')
        return fail
          ? r.fulfill({ status: 409, json: { error: 'Members use this plan' } })
          : r.fulfill({ json: { ok: true } });
      return r.fulfill({ json: path.endsWith('/membership-plans') ? { plans: [plan] } : { members: [] } });
    });
    await page.goto(fixture);
    await page.getByRole('button', { name: 'Plans', exact: true }).click();
    await page.getByRole('button', { name: 'Edit plan Regular' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText('Only allowed if no members');
    await dialog.getByRole('button', { name: 'Delete plan', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Members use this plan');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveAccessibleName('Edit plan');
    fail = false;
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByRole('button', { name: 'Delete plan', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test('hospitality membership batch plan import protects pending work and reports uncertainty', async ({ page }) => {
  let writes = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/**', async r => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith('/membership-plans/batch')) {
      writes++;
      expect(r.request().postDataJSON()).toEqual({ items: [{ name: 'Regular', period: 'monthly', fee: '100' }] });
      await new Promise<void>(resolve => {
        release = resolve;
      });
      return r.fulfill({ status: 500, json: { error: 'Import response lost' } });
    }
    return r.fulfill({ json: path.endsWith('/membership-plans') ? { plans: [] } : { members: [] } });
  });
  await page.goto('/tests/e2e/fixtures/hospitality-members.html');
  await page.getByRole('button', { name: 'Plans', exact: true }).click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'plans.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,period,fee\nRegular,monthly,100\n'),
  });
  await page.getByRole('button', { name: 'Import 1 plans', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Importing...' })).toBeDisabled();
  await page.getByRole('button', { name: 'Close import' }).click();
  await expect(page.getByRole('heading', { name: 'Import plans from CSV / Excel' })).toBeVisible();
  await expect.poll(() => writes).toBe(1);
  release!();
  await expect(page.getByText('Import result could not be confirmed')).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Import plans from CSV / Excel' })).toHaveCount(0);
});

test.describe('hospitality operations batch', () => {
  const fixture = '/tests/e2e/fixtures/hospitality-operations.html';
  const sales = {
    period: 'today',
    periodStart: '2027-01-01',
    sales: {
      revenue: 123.75,
      orderCount: 2,
      dineIn: { revenue: 100.25, orders: 1 },
      parcel: { revenue: 23.5, orders: 1 },
    },
    byDay: [{ date: '2027-01-01', revenue: 123.75, orders: 2, dineIn: 1, parcel: 1 }],
    expenses: { total: 10.5, count: 1, byCategory: [{ category: 'Supplies', total: 10.5, count: 1 }] },
    gst: { chargeGst: true, pricesIncludeGst: true, note: 'Server GST note' },
  };
  test('sales period changes hide stale figures, ignore superseded results and retain paise', async ({
    page,
  }, testInfo) => {
    let first = true;
    let release: (() => void) | undefined;
    let returned = false;
    await page.route('**/api/**', async r => {
      const week = new URL(r.request().url()).searchParams.get('period') === 'week';
      if (first) {
        first = false;
        await new Promise<void>(resolve => {
          release = resolve;
        });
      }
      await r.fulfill({
        json: { ...sales, period: week ? 'week' : 'today', sales: { ...sales.sales, revenue: week ? 987.65 : 123.75 } },
      });
      if (!week) returned = true;
    });
    await page.goto(`${fixture}?accounts`);
    await expect.poll(() => !!release).toBe(true);
    await page.getByRole('button', { name: 'This week', exact: true }).click();
    await expect(page.getByText('₹987.65', { exact: true })).toBeVisible();
    release!();
    await expect.poll(() => returned).toBe(true);
    await expect(page.getByText('₹987.65', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Daily sales' })).toContainText('₹123.75');
    await expect(page.getByRole('region', { name: 'Expenses by category' })).toContainText('₹10.50');
    await page.screenshot({
      path: testInfo.outputPath('hospitality-sales-web.png'),
      fullPage: true,
      animations: 'disabled',
    });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export daily sales' }).click();
    expect((await download).suggestedFilename()).toContain('hospitality-sales-week');
  });
  test('mobile accounts exposes retry instead of zero totals after a failed period load', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let fail = true;
    await page.route('**/api/**', r =>
      fail ? r.fulfill({ status: 500, json: { error: 'Summary unavailable' } }) : r.fulfill({ json: sales }),
    );
    await page.goto(`${fixture}?accounts&mobile&dark`);
    await expect(page.getByRole('alert')).toContainText('Summary unavailable');
    await expect(page.getByText('₹0.00', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Export daily sales' })).toBeDisabled();
    fail = false;
    await page.getByRole('button', { name: 'Refresh report' }).click();
    await expect(page.getByRole('region', { name: 'Daily sales' })).toContainText('₹123.75');
    await expect(page.getByRole('region', { name: 'GST note' })).toContainText('Server GST note');
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath('hospitality-sales-mobile.png'),
      fullPage: true,
      animations: 'disabled',
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    fail = true;
    await page.getByRole('button', { name: 'This week', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Summary unavailable');
    await expect(page.getByRole('region', { name: 'Daily sales' })).toHaveCount(0);
  });
  test('desktop overview separates live counts from selected-period sales', async ({ page }, testInfo) => {
    await page.route('**/api/**', r =>
      r.fulfill({
        json: {
          period: 'today',
          periodStart: '2027-01-01',
          tables: { total: 8, occupied: 3, billing: 1, available: 2, cleaning: 2 },
          orders: { revenue: 123.75, total: 2, dineIn: 1, parcel: 1 },
          kitchenQueueDepth: 5,
          parcelsOpen: 2,
          queueWaiting: 4,
        },
      }),
    );
    await page.goto(`${fixture}?desktop`);
    await expect(page.getByRole('region', { name: 'Live service' })).toContainText('4/8');
    await expect(page.getByRole('region', { name: 'Live service' })).toContainText('Waiting parties');
    await expect(page.getByText('₹123.75', { exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('hospitality-overview-desktop.png'),
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('floor bulk cancellation guards exact selection, pending Escape and partial failures', async ({ page }) => {
    const tables = [
      { id: 'a', name: 'Garden 1', zone: 'Garden', seats: 4, status: 'occupied', open_items: 1 },
      { id: 'b', name: 'Garden 2', zone: 'Garden', seats: 2, status: 'available', open_items: 0 },
    ];
    let writes = 0;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'POST') {
        expect(r.request().postDataJSON()).toEqual({ tableIds: ['a'] });
        writes++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: { cancelled: 0, errors: ['Busy order changed'] } });
      }
      return r.fulfill({ json: { tables } });
    });
    await page.goto('/tests/e2e/fixtures/hospitality-floor.html');
    await page.getByRole('button', { name: 'Manage tables' }).click();
    await page.getByRole('checkbox', { name: 'Select Garden 1', exact: true }).check();
    await page.getByRole('checkbox', { name: 'Select Garden 2', exact: true }).check();
    await page.getByRole('button', { name: 'Cancel orders (1)' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Garden 1 · Garden');
    await expect(dialog).not.toContainText('Garden 2');
    await dialog.getByRole('button', { name: 'Cancel orders', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Working…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Notice')).toContainText('Cancelled 0; 1 failed');
  });
  test('floor bulk deletion retains failure context and recovers refresh errors', async ({ page }) => {
    let failRead = false;
    let failWrite = true;
    const table = { id: 't', name: 'Hall 1', zone: 'Main', seats: 4, status: 'available', open_items: 0 };
    await page.route('**/api/**', r => {
      if (r.request().method() === 'POST') {
        expect(r.request().postDataJSON()).toEqual({ ids: ['t'] });
        failRead = failWrite;
        return failWrite
          ? r.fulfill({ status: 500, json: { error: 'Delete response lost' } })
          : r.fulfill({ json: { deleted: 1, errors: [] } });
      }
      return failRead
        ? r.fulfill({ status: 500, json: { error: 'Floor offline' } })
        : r.fulfill({ json: { tables: [table] } });
    });
    await page.goto('/tests/e2e/fixtures/hospitality-floor.html');
    await page.getByRole('button', { name: 'Manage tables' }).click();
    await page.getByRole('checkbox', { name: 'Select Hall 1' }).check();
    await page.getByRole('button', { name: 'Delete selected (1)' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Delete selected', exact: true }).click();
    await expect(dialog.getByRole('alert').first()).toContainText('Delete response lost');
    await expect(dialog.getByRole('button', { name: 'Delete selected', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    failRead = false;
    failWrite = false;
    await page.getByRole('button', { name: 'Retry floor' }).click();
    await page.getByRole('button', { name: 'Delete selected (1)' }).click();
    await dialog.getByRole('button', { name: 'Delete selected', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Notice')).toContainText('Deleted 1 table(s)');
  });
});

test.describe('cashbook workflow batch', () => {
  const fixture = '/tests/e2e/fixtures/cashbook.html';
  const branch = { id: 'b', name: 'Garden' };
  const entry = {
    id: 'e',
    category: 'Sales',
    description: 'Lunch collections',
    amount: 123.75,
    expenseDate: '2027-01-02',
    paymentMethod: 'Cash',
    direction: 'in',
    branchId: 'b',
    createdByName: 'Maya',
  };
  const summary = { moneyIn: 123.75, moneyOut: 10.5, byBranch: [{ branchId: 'b', moneyIn: 123.75, moneyOut: 10.5 }] };
  test('head office stays read-only and branch filtering ignores superseded results', async ({ page }, testInfo) => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    let oldReturns = 0;
    await page.route('**/api/**', async r => {
      const url = new URL(r.request().url());
      if (url.pathname.endsWith('/branches')) return r.fulfill({ json: [branch] });
      const selected = url.searchParams.get('branchId');
      if (!selected) await gate;
      await r.fulfill({
        json: url.pathname.endsWith('/cash-summary')
          ? summary
          : [{ ...entry, category: selected ? 'Garden sale' : 'Old all-branch sale' }],
      });
      if (!selected) oldReturns++;
    });
    await page.goto(fixture);
    await page.getByRole('combobox', { name: 'Branch', exact: true }).selectOption('b');
    await expect(page.getByRole('region', { name: 'Entries' })).toContainText('Garden sale');
    release!();
    await expect.poll(() => oldReturns).toBe(2);
    await expect(page.getByText('Old all-branch sale')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Delete .* entry/ })).toHaveCount(0);
    await expect(page.getByText('₹113.25', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('cashbook-web.png'), fullPage: true, animations: 'disabled' });
    await page.getByLabel('From', { exact: true }).fill('2027-02-01');
    await page.getByLabel('To', { exact: true }).fill('2027-01-01');
    await expect(page.getByRole('alert')).toContainText('From on or before To');
    await expect(page.getByRole('region', { name: 'Entries' })).toHaveCount(0);
  });
  test('branch staff retain failed entry drafts and cannot duplicate pending saves', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let writes = 0;
    let failed = true;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const url = new URL(r.request().url());
      if (url.pathname.endsWith('/branches')) return r.fulfill({ json: [branch] });
      if (r.request().method() === 'POST') {
        writes++;
        expect(r.request().postDataJSON()).toEqual({
          category: 'Collection',
          description: 'Counter cash',
          amount: 75.25,
          expenseDate: '2027-01-02',
          paymentMethod: 'UPI',
          direction: 'in',
        });
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return failed
          ? r.fulfill({ status: 500, json: { error: 'Entry unavailable' } })
          : r.fulfill({ json: { id: 'new' } });
      }
      expect(url.searchParams.get('branchId')).toBe('b');
      return r.fulfill({ json: url.pathname.endsWith('/cash-summary') ? summary : [entry] });
    });
    await page.goto(`${fixture}?branch&staff&mobile&dark`);
    await expect(page.getByRole('region', { name: 'Entries' })).toContainText('₹123.75');
    await expect(page.getByRole('button', { name: 'Branches', exact: true })).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Branch', exact: true })).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('cashbook-mobile.png'), fullPage: true, animations: 'disabled' });
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Money in', exact: true }).click();
    await dialog.getByLabel('Category', { exact: true }).fill('Collection');
    await dialog.getByRole('spinbutton', { name: 'Amount (₹)' }).fill('75.25');
    await dialog.getByLabel('Date', { exact: true }).fill('2027-01-02');
    await dialog.getByRole('combobox', { name: 'Method', exact: true }).selectOption('UPI');
    await dialog.getByRole('textbox', { name: 'Description' }).fill('Counter cash');
    await dialog.getByRole('button', { name: 'Save entry' }).click();
    await expect(dialog.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog.getByRole('alert')).toContainText('Entry unavailable');
    await expect(dialog.getByRole('spinbutton', { name: 'Amount (₹)' })).toHaveValue('75.25');
    failed = false;
    await dialog.getByRole('button', { name: 'Save entry' }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
  });
  test('entry deletion confirms the amount and guards pending dismissal', async ({ page }) => {
    let removed = false;
    let release: (() => void) | undefined;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/branches')) return r.fulfill({ json: [branch] });
      if (r.request().method() === 'DELETE') {
        expect(path).toMatch(/\/expenses\/e$/);
        await new Promise<void>(resolve => {
          release = resolve;
        });
        removed = true;
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: path.endsWith('/cash-summary') ? summary : removed ? [] : [entry] });
    });
    await page.goto(`${fixture}?branch&staff`);
    await page.getByRole('button', { name: 'Delete Sales entry' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('₹123.75');
    await dialog.getByRole('button', { name: 'Delete permanently' }).click();
    await expect(dialog.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => !!release).toBe(true);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('No entries for this period.')).toBeVisible();
  });
  test('settings branch management recovers loads, preserves names and confirms unassignment', async ({
    page,
  }, testInfo) => {
    let releaseDelete: (() => void) | undefined;
    let branchFail = true;
    let createFail = true;
    let branches = [branch];
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (r.request().method() === 'POST') {
        expect(r.request().postDataJSON()).toEqual({ name: 'Window' });
        if (createFail) return r.fulfill({ status: 500, json: { error: 'Branch save unavailable' } });
        const created = { id: 'w', name: 'Window' };
        branches.push(created);
        return r.fulfill({ json: created });
      }
      if (r.request().method() === 'DELETE') {
        await new Promise<void>(resolve => {
          releaseDelete = resolve;
        });
        branches = branches.filter(b => b.id !== 'w');
        return r.fulfill({ json: { ok: true } });
      }
      if (path.endsWith('/branches'))
        return branchFail
          ? r.fulfill({ status: 500, json: { error: 'Branch list unavailable' } })
          : r.fulfill({ json: branches });
      return r.fulfill({ json: path.endsWith('/cash-summary') ? summary : [entry] });
    });
    await page.goto('/tests/e2e/fixtures/settings-reliability.html?branches');
    await expect(page.getByRole('alert')).toContainText('Branch list unavailable');
    branchFail = false;
    await page.getByRole('button', { name: 'Retry branches' }).click();
    await expect(page.getByRole('region', { name: 'Branch management' })).toContainText('Garden');
    await page.getByRole('button', { name: 'Add branch', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'New branch name' }).fill('Window');
    await dialog.getByRole('button', { name: 'Save branch' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Branch save unavailable');
    await expect(dialog.getByRole('textbox', { name: 'New branch name' })).toHaveValue('Window');
    createFail = false;
    await dialog.getByRole('button', { name: 'Save branch' }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Delete branch Window' }).click();
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText('Users assigned to it will be unassigned');
    await dialog.getByRole('button', { name: 'Delete permanently' }).click();
    await expect(dialog.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect.poll(() => !!releaseDelete).toBe(true);
    releaseDelete!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete branch Window' })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('settings-branches.png') });
  });
  test('failed Cash Book load has no false zero totals and can retry', async ({ page }) => {
    let fail = true;
    await page.route('**/api/**', r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/branches')) return r.fulfill({ json: [branch] });
      if (fail) return r.fulfill({ status: 500, json: { error: 'Cash Book unavailable' } });
      return r.fulfill({ json: path.endsWith('/cash-summary') ? summary : [entry] });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('Cash Book unavailable');
    await expect(page.getByText('₹0.00', { exact: true })).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: 'Refresh Cash Book' }).click();
    await expect(page.getByRole('region', { name: 'Entries' })).toContainText('₹123.75');
  });
});

test.describe('cashbook local date boundary', () => {
  test.use({ timezoneId: 'Asia/Kolkata' });
  test('today and entry defaults use the local calendar after UTC midnight boundary', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-01T20:00:00Z'));
    await page.route('**/api/**', r => {
      const url = new URL(r.request().url());
      if (url.pathname.endsWith('/branches')) return r.fulfill({ json: [{ id: 'b', name: 'Garden' }] });
      expect(url.searchParams.get('from')).toBe('2027-01-02');
      expect(url.searchParams.get('to')).toBe('2027-01-02');
      return r.fulfill({
        json: url.pathname.endsWith('/cash-summary') ? { moneyIn: 0, moneyOut: 0, byBranch: [] } : [],
      });
    });
    await page.goto('/tests/e2e/fixtures/cashbook.html?branch&staff');
    await expect(page.getByLabel('From', { exact: true })).toHaveValue('2027-01-02');
    await expect(page.getByLabel('To', { exact: true })).toHaveValue('2027-01-02');
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    await expect(page.getByRole('dialog').getByLabel('Date', { exact: true })).toHaveValue('2027-01-02');
  });
});

test.describe('service seat management batch', () => {
  const fixture = '/tests/e2e/fixtures/service-seats.html';
  const user = {
    id: 'u',
    name: 'Maya',
    email: 'maya@example.test',
    role: 'Staff',
    mobileSlots: 1,
    desktopSlots: 1,
    devices: [
      {
        id: 'd',
        userId: 'u',
        deviceKind: 'mobile',
        machineId: 'test-device',
        label: 'Test phone',
        boundAt: null,
        lastSeen: null,
      },
    ],
    whatsappApiAllowed: true,
    whatsappPhoneNumberId: 'test-phone-id',
    whatsappAccessTokenConfigured: true,
  };
  const payload = {
    clientAccessMode: 'both',
    businessType: 'service',
    companySessionLock: true,
    planMaxUsers: 3,
    activeUserCount: 1,
    activeSession: null,
    whatsappBusinessEnabled: true,
    whatsappSendMode: 'per_user',
    users: [user],
  };
  test('load recovery and access changes guard pending work and preserve another user draft', async ({
    page,
  }, testInfo) => {
    let fail = true;
    let writes = 0;
    let release: (() => void) | undefined;
    let mode = 'both';
    await page.route('**/api/**', async r => {
      if (r.request().method() === 'PUT') {
        writes++;
        mode = r.request().postDataJSON().clientAccessMode;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: { ok: true } });
      }
      return fail
        ? r.fulfill({ status: 500, json: { error: 'Seats unavailable' } })
        : r.fulfill({ json: { ...payload, clientAccessMode: mode } });
    });
    await page.goto(fixture);
    await expect(page.getByRole('alert')).toContainText('Seats unavailable');
    await expect(page.getByRole('button', { name: 'Mobile only', exact: true })).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: 'Retry seats' }).click();
    const card = page.getByRole('article', { name: 'Maya' });
    await card.getByRole('spinbutton', { name: 'Mobile', exact: true }).fill('2');
    await page.getByRole('button', { name: 'Browser only', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Mobile only', exact: true })).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(page.getByRole('button', { name: 'Browser only', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card.getByRole('spinbutton', { name: 'Mobile', exact: true })).toHaveValue('2');
    await page.screenshot({
      path: testInfo.outputPath('service-seats-web.png'),
      fullPage: true,
      animations: 'disabled',
    });
  });
  test('slot validation and WhatsApp updates do not resubmit stored secrets', async ({ page }) => {
    const bodies: object[] = [];
    await page.route('**/api/**', r => {
      if (r.request().method() === 'PUT') {
        bodies.push(r.request().postDataJSON());
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: { ...payload, users: [{ ...user, whatsappAccessToken: 'server-test-secret' }] } });
    });
    await page.goto(fixture);
    const card = page.getByRole('article', { name: 'Maya' });
    await expect(card.getByLabel('Access token', { exact: true })).toHaveValue('');
    await card.getByRole('spinbutton', { name: 'Mobile', exact: true }).fill('1.5');
    await card.getByRole('button', { name: 'Save slots' }).click();
    await expect(page.getByRole('alert')).toContainText('whole numbers');
    expect(bodies).toHaveLength(0);
    await card.getByRole('spinbutton', { name: 'Mobile', exact: true }).fill('3');
    await card.getByRole('button', { name: 'Save slots' }).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toEqual({ mobileSlots: 3, desktopSlots: 1 });
    await card.getByLabel('Phone number ID', { exact: true }).fill('replacement-test-id');
    await card.getByRole('button', { name: 'Save WhatsApp' }).click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toEqual({ whatsappApiAllowed: true, whatsappPhoneNumberId: 'replacement-test-id' });
  });
  test('unbind and delete use guarded confirmations; notification failures retain drafts', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let writes = 0;
    let release: (() => void) | undefined;
    let devices = user.devices;
    let deleted = false;
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/notify')) return r.fulfill({ status: 500, json: { error: 'Notification unavailable' } });
      if (r.request().method() !== 'GET') {
        writes++;
        await new Promise<void>(resolve => {
          release = resolve;
        });
        if (path.endsWith('/unbind')) devices = [];
        if (r.request().method() === 'DELETE') deleted = true;
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: { ...payload, users: deleted ? [] : [{ ...user, devices }] } });
    });
    await page.goto(`${fixture}?mobile`);
    await page.getByRole('button', { name: 'Unbind', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Working…' })).toBeDisabled();
    await expect.poll(() => writes).toBe(1);
    release!();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Notify', exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Notification title' }).fill('Test notice');
    await dialog.getByRole('textbox', { name: 'Notification message' }).fill('Mock message only');
    await dialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Notification unavailable');
    await expect(dialog.getByRole('textbox', { name: 'Notification title' })).toHaveValue('Test notice');
    await page.keyboard.press('Escape');
    await page.screenshot({
      path: testInfo.outputPath('service-seats-mobile.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await page.getByRole('article', { name: 'Maya' }).getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog).toContainText('anonymized');
    expect(writes).toBe(1);
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect.poll(() => writes).toBe(2);
    release!();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('article', { name: 'Maya' })).toHaveCount(0);
  });
  test('tenant switch discards old results and reset links handle clipboard failure honestly', async ({ page }) => {
    let release: (() => void) | undefined;
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('Clipboard blocked')) },
      });
    });
    await page.route('**/api/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('/reset-token'))
        return r.fulfill({
          json: {
            resetLink: 'https://example.test/reset/mock-only',
            expiresAt: '2027-02-01',
            userName: 'Ravi',
            email: 'ravi@example.test',
          },
        });
      if (path.includes('tenant-a')) {
        await new Promise<void>(resolve => {
          release = resolve;
        });
        return r.fulfill({ json: payload });
      }
      return r.fulfill({ json: { ...payload, planMaxUsers: 1, users: [{ ...user, name: 'Ravi' }] } });
    });
    await page.goto(fixture);
    await expect.poll(() => !!release).toBe(true);
    await page.getByRole('button', { name: 'Switch test tenant' }).click();
    await expect(page.getByRole('article', { name: 'Ravi' })).toBeVisible();
    release!();
    await expect(page.getByRole('article', { name: 'Maya' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add user', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Share reset link' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Reset link', { exact: true })).toHaveValue('https://example.test/reset/mock-only');
    await dialog.getByRole('button', { name: 'Copy reset link' }).click();
    await expect(page.getByLabel('Notice')).toContainText('Could not copy');
  });
});

test('service seat management batch user creation retains failed drafts and blocks repeat submission', async ({
  page,
}) => {
  let attempts = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/**', async r => {
    if (r.request().method() === 'POST') {
      attempts++;
      expect(r.request().postDataJSON()).toEqual({
        name: 'Test user',
        email: 'test@example.test',
        password: 'mock-password-only',
        mobileSlots: 2,
        desktopSlots: 1,
      });
      await new Promise<void>(resolve => {
        release = resolve;
      });
      return attempts === 1
        ? r.fulfill({ status: 500, json: { error: 'Create unavailable' } })
        : r.fulfill({ json: { ok: true } });
    }
    return r.fulfill({
      json: {
        clientAccessMode: 'both',
        businessType: 'service',
        planMaxUsers: 3,
        activeUserCount: 0,
        activeSession: null,
        users: [],
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/service-seats.html');
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  await page.getByRole('textbox', { name: 'New user name' }).fill('Test user');
  await page.getByRole('textbox', { name: 'New user email' }).fill('test@example.test');
  await page.getByLabel('New user password').fill('mock-password-only');
  await page.getByRole('spinbutton', { name: 'Mobile (phone app)' }).fill('2');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeDisabled();
  await expect.poll(() => attempts).toBe(1);
  release!();
  await expect(page.getByRole('alert')).toContainText('Create unavailable');
  await expect(page.getByRole('textbox', { name: 'New user name' })).toHaveValue('Test user');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect.poll(() => attempts).toBe(2);
  release!();
  await expect(page.getByRole('textbox', { name: 'New user name' })).toHaveCount(0);
});

test.describe('mobile overlay clearance', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  async function mockNativeTabs(page: import('@playwright/test').Page) {
    await page.addInitScript(() => {
      Object.assign(window, {
        androidBridge: {},
        Capacitor: {
          PluginHeaders: [
            {
              name: 'DhandhoNativeTabs',
              methods: [
                ...['setItems', 'setSelectedTab', 'setAppearance', 'setVisible', 'removeListener'].map(name => ({
                  name,
                  rtype: 'promise',
                })),
                { name: 'addListener', rtype: 'callback' },
              ],
            },
          ],
          nativePromise: async (_plugin: string, method: string, options: { visible?: boolean }) => {
            if (method === 'setVisible') document.documentElement.dataset.nativeVisible = String(options.visible);
          },
          nativeCallback: () => 'test-listener',
        },
      });
      document.documentElement.classList.add('dg-capacitor-native', 'dg-mobile-dense');
    });
  }

  test('native tabs stay hidden through nested dialogs and restore after closing', async ({ page }, testInfo) => {
    await mockNativeTabs(page);
    await page.goto('/tests/e2e/fixtures/mobile-overlays.html');
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'true');
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'false');
    const form = page.getByRole('dialog', { name: 'Category form' });
    await expect(form).toBeVisible();
    expect(await form.evaluate(el => !!el.closest('.app-shell'))).toBe(false);
    await expect
      .poll(async () => {
        const bounds = (await form.boundingBox())!;
        return bounds.y + bounds.height;
      })
      .toBeLessThanOrEqual(845);
    await form.getByRole('textbox', { name: 'Name', exact: true }).fill('Breakfast');
    await form.getByRole('button', { name: 'Open confirmation' }).click();
    await page.getByRole('button', { name: 'Return to form' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'false');
    await expect(form.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Breakfast');
    await page.screenshot({ path: testInfo.outputPath('mobile-category-clearance.png') });
    await form.getByRole('button', { name: 'Save category' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'true');
  });

  test('long forms and footer fit a shortened visual viewport', async ({ page }, testInfo) => {
    await mockNativeTabs(page);
    await page.goto('/tests/e2e/fixtures/mobile-overlays.html');
    await page.getByRole('button', { name: 'Open long form' }).click();
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: 360 });
      Object.defineProperty(window.visualViewport!, 'offsetTop', { configurable: true, value: 24 });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    const form = page.getByRole('dialog', { name: 'Category form' });
    await expect.poll(async () => Math.round((await form.boundingBox())!.height)).toBe(360);
    const save = form.getByRole('button', { name: 'Save category' });
    await expect
      .poll(async () => {
        const bounds = (await save.boundingBox())!;
        return bounds.y + bounds.height;
      })
      .toBeLessThanOrEqual(384);
    await form.getByRole('textbox', { name: 'Field 23', exact: true }).fill('Reachable');
    await expect(form.getByRole('textbox', { name: 'Field 23', exact: true })).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('mobile-keyboard-clearance.png') });
    await save.click();
    await expect(form).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'false');
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: 844 });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect(page.locator('html')).toHaveAttribute('data-native-visible', 'true');
  });

  test('browser bottom bar is compact and yields to forms', async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/mobile-overlays.html');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    await expect(nav).toBeVisible();
    expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(57);
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    await expect(nav).toBeHidden();
    await page.getByRole('dialog').getByRole('button', { name: 'Save category' }).click();
    await expect(nav).toBeVisible();
  });
});

for (const platform of ['web', 'desktop', 'mobile', 'mobile-staff']) {
  test(`cashbook shell opens Home and keeps expiry only in notifications on ${platform}`, async ({
    page,
  }, testInfo) => {
    if (platform.startsWith('mobile')) await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      let body: unknown = {};
      if (path === '/api/notifications')
        body = {
          items: [
            {
              id: 'expiry-fixture',
              kind: 'subscription',
              priority: 'high',
              title: 'Subscription ending soon',
              body: 'Subscription ends in 13 days.',
              hrefTab: 'settings',
            },
          ],
          generatedAt: new Date().toISOString(),
        };
      if (path.endsWith('/expenses') || path.endsWith('/branches')) body = [];
      if (path.endsWith('/home-summary'))
        body = {
          date: '2027-01-02',
          branchId: null,
          opening: 0,
          closing: 0,
          netMovement: 0,
          moneyIn: 0,
          moneyOut: 0,
          inCount: 0,
          outCount: 0,
          totalCount: 0,
          sparkline: [],
          recent: [],
        };
      if (path.endsWith('/cash-summary')) body = { moneyIn: 0, moneyOut: 0, byBranch: [] };
      await route.fulfill({ json: body });
    });
    await page.goto(`/tests/e2e/fixtures/cashbook-shell.html?${platform.replace('-staff', '&staff')}`);
    await expect(page.locator('.hcb-root')).toBeVisible();
    if (platform.startsWith('mobile'))
      await expect(
        page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Home', exact: true }),
      ).toBeVisible();
    await page.getByRole('button', { name: 'Cash Book', exact: true }).first().click();
    await expect(page.locator('.cashbook-workspace, .cbm-root')).toBeVisible();
    await expect(page.getByText(/Your subscription expires/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Branches', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add branch', exact: true })).toHaveCount(0);
    if (platform.startsWith('mobile')) {
      await expect(
        page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Cash Book' }),
      ).toBeVisible();
    }
    await page.getByRole('button', { name: 'Notifications', exact: true }).click();
    const reminder = page.getByText('Subscription ends in 13 days.', { exact: true });
    await expect(reminder).toBeVisible();
    const noticeBounds = (await reminder.boundingBox())!;
    expect(noticeBounds.x).toBeGreaterThanOrEqual(0);
    expect(noticeBounds.x + noticeBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.screenshot({ path: testInfo.outputPath(`cashbook-${platform}-notifications.png`) });
    await reminder.click();
    if (platform.endsWith('staff')) {
      await expect(page.getByRole('heading', { name: 'Global Settings' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Branches/ })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Branch management' })).toHaveCount(0);
      return;
    }
    await page
      .getByRole('button', { name: /Branches/ })
      .first()
      .click();
    await expect(page.getByRole('region', { name: 'Branch management' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`settings-${platform}-branches.png`) });
    await page.getByRole('button', { name: 'Add branch', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Add branch', exact: true })).toBeVisible();
  });
}

test('Cash Book Home mobile grant is visible and saves independently in Super Admin', async ({ page }, testInfo) => {
  let grants: Record<string, boolean> = { cashbook: true, analytics: false, accounts: false, chatbot: false };
  let writes = 0;
  await page.route('**/api/**', async route => {
    if (route.request().method() === 'PUT') {
      grants = route.request().postDataJSON().mobileFeatures;
      expect(grants.cashbook).toBe(true);
      expect(grants.cashbook_home).toBe(writes > 0);
      writes++;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json: {
        businessType: 'cashbook',
        clientAccessMode: 'both',
        mobileFeatures: grants,
        users: [],
        activeUserCount: 0,
        planMaxUsers: null,
      },
    });
  });
  await page.goto('/tests/e2e/fixtures/service-seats.html');
  const home = page.getByRole('checkbox', { name: 'Cash Book Home', exact: true });
  await expect(home).toBeChecked();
  await home.click();
  await expect(home).not.toBeChecked();
  await home.click();
  await expect(home).toBeChecked();
  await expect.poll(() => writes).toBe(2);
  await expect(page.getByRole('checkbox', { name: 'Cash Book', exact: true })).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('cashbook-home-mobile-grants.png') });
});

test('Cash Book Home explicit mobile denial still hides Home without hiding the ledger', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith('/cash-summary')
      ? { moneyIn: 0, moneyOut: 0, byBranch: [] }
      : path.endsWith('/branches') || path.endsWith('/expenses')
        ? []
        : {};
    await route.fulfill({ json: body });
  });
  await page.goto('/tests/e2e/fixtures/cashbook-shell.html?mobile&deny-home');
  await expect(page.locator('.cashbook-workspace, .cbm-root')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav.getByRole('button', { name: 'Home', exact: true })).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'Cash Book', exact: true })).toBeVisible();
});
