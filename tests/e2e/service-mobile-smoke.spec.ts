/**
 * Offline service-mobile web smoke (dist-service-mobile + PGlite in browser).
 * Mocks cloud license APIs; exercises activate → provision → client → invoice → payment.
 *
 * Prereq: npm run build:service-mobile (webServer starts preview only).
 */
import { test, expect, type Page } from '@playwright/test';

const LICENSE_KEY = 'DG-SM-E2E00001-E2E00002';
const ADMIN_EMAIL = 'admin@e2e.local';
const ADMIN_PASSWORD = 'TestPass123!';

const ACTIVATE_BODY = {
  valid: true,
  licenseKey: LICENSE_KEY,
  companyName: 'E2E Service Co',
  businessType: 'service',
  maxUsers: 1,
  adminEmail: ADMIN_EMAIL,
  validUntil: '2099-12-31',
  settings: {},
  tabConfig: {},
  hasBackup: false,
};

async function mockServiceMobileCloud(page: Page) {
  await page.route('**/api/service-mobile/**', async route => {
    const url = route.request().url();
    if (url.includes('/activate')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ACTIVATE_BODY) });
      return;
    }
    if (url.includes('/heartbeat')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, settings: {}, notifications: [] }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });
}

async function resetOfflineStorage(page: Page) {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('/pglite/dhandho-service-mobile');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  });
  await page.reload({ waitUntil: 'networkidle' });
}

test.describe('offline service-mobile smoke', () => {
  test.beforeEach(async ({ page }) => {
    // dist-service-mobile in vite preview is a Cap build — stub native shell so ERP login isn't browser-blocked.
    await page.addInitScript(() => {
      (window as unknown as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
        isNativePlatform: () => true,
      };
    });
    await resetOfflineStorage(page);
    await mockServiceMobileCloud(page);
  });

  test('cold start shows license onboarding', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Offline Mobile setup' })).toBeVisible();
    await expect(page.getByPlaceholder('DG-SM-…')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activate this phone' })).toBeVisible();
  });

  test('activate reaches restore step', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Offline Mobile setup' })).toBeVisible({ timeout: 60_000 });
    await page.getByPlaceholder('DG-SM-…').fill(LICENSE_KEY);
    await page.getByRole('button', { name: 'Activate this phone' }).click();
    await expect(page.getByRole('button', { name: 'Start fresh (no backup)' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('E2E Service Co')).toBeVisible();
  });

  test('activate → provision → client → invoice → payment', async ({ page }) => {
    await page.addLocatorHandler(page.getByRole('dialog', { name: 'Install app' }), async dialog =>
      dialog.getByRole('button', { name: 'Not now' }).click(),
    );

    // "Masters"/"Invoice" also exist in an off-screen desktop-style sidebar in the DOM —
    // scope to the phone shell's bottom nav (aria-label="Primary") to avoid strict-mode
    // violations from matching both.
    const bottomNav = () => page.getByLabel('Primary');
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Offline Mobile setup' })).toBeVisible({ timeout: 60_000 });
    await page.getByPlaceholder('DG-SM-…').fill(LICENSE_KEY);
    await page.getByRole('button', { name: 'Activate this phone' }).click();

    await expect(page.getByRole('button', { name: 'Start fresh (no backup)' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Start fresh (no backup)' }).click();

    const pwd = page.locator('input[type="password"]').first();
    await pwd.fill(ADMIN_PASSWORD);
    await page.locator('input[type="password"]').nth(1).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Finish setup' }).click();

    await expect(page.getByRole('heading', { name: 'E2E Service Co' })).toBeVisible({ timeout: 120_000 });
    await page.locator('#login-email').fill(ADMIN_EMAIL);
    await page.locator('#login-password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /^Login$/i }).click();

    // After the sign-in film, the primary phone navigation is available.
    await expect(bottomNav().getByRole('button', { name: 'Masters' })).toBeVisible({ timeout: 60_000 });

    await bottomNav().getByRole('button', { name: 'Masters' }).click();
    await expect(page.getByText('Clients & rates')).toBeVisible({ timeout: 30_000 });

    const addClient = page.getByRole('button', { name: /Add Client/i });
    if (
      await addClient
        .waitFor({ state: 'visible', timeout: 30_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await addClient.click();
    } else {
      await page.getByRole('button', { name: 'Clients' }).click();
      await page.getByRole('button', { name: /Add Client/i }).click();
    }

    // Hub's "Add Client" empty-state action opens the full Client Master screen —
    // its own toolbar "+ Add Client" button opens the actual create form.
    await expect(page.getByRole('heading', { name: 'Client Master' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Add Client/i }).click();

    await expect(page.getByRole('heading', { name: 'Add Client' })).toBeVisible({ timeout: 15_000 });
    await page.getByLabel('Name').fill('E2E Test Client');
    await page.getByLabel(/^Phone/i).fill('9876543210');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('E2E Test Client')).toBeVisible({ timeout: 20_000 });

    await bottomNav().getByRole('button', { name: 'Invoice' }).click();
    await page.getByRole('button', { name: /New Invoice/i }).click();
    const invoice = page.getByRole('dialog', { name: 'New Invoice' });
    await expect(invoice).toBeVisible({ timeout: 20_000 });
    await invoice.getByPlaceholder('Type client name…').fill('E2E Test Client');
    await page.getByRole('button', { name: /E2E Test Client.*9876543210/ }).click();
    await invoice.getByRole('button', { name: 'Next', exact: true }).click();
    await invoice.getByLabel('Item name', { exact: true }).fill('Consulting session');
    await invoice.getByLabel('Quantity', { exact: true }).fill('2');
    await invoice.getByLabel('Rate', { exact: true }).fill('500');
    await invoice.getByLabel('Discount %', { exact: true }).fill('10');
    await invoice.getByRole('button', { name: 'Next', exact: true }).click();
    // Service companies start with GST disabled: 2 × 500 less 10% = 900.
    await expect(invoice.getByText('₹900', { exact: true }).filter({ visible: true })).toBeVisible();
    await invoice.getByRole('button', { name: 'Create & Send', exact: true }).click();
    const created = page.getByRole('dialog', { name: 'Invoice Created' });
    await expect(created.getByText(/is ready/)).toBeVisible();
    await expect(created.getByText('E2E Test Client · ₹900')).toBeVisible();
    await created.getByRole('button', { name: 'Print', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'Print preview', exact: true });
    await expect(preview).toBeVisible();
    const printBody = page.frameLocator('iframe[title="Print preview"]').locator('body');
    await expect(printBody).toContainText('E2E Test Client');
    await expect(printBody).toContainText('Consulting session');
    await expect(printBody).toContainText('900');
    await preview.getByRole('button', { name: 'Close', exact: true }).click();
    await created.getByRole('button', { name: 'Done', exact: true }).click();

    const bill = () => page.getByRole('button', { name: /E2E Test Client.*₹900/ });
    await expect(bill()).toContainText('Balance due ₹900');
    await page.getByRole('button', { name: 'Record Payment', exact: true }).filter({ visible: true }).click();
    const payment = page.getByRole('dialog', { name: 'Record Payment' });
    await payment.getByLabel('Amount (₹)', { exact: true }).fill('400');
    await payment.getByRole('button', { name: 'Record Payment', exact: true }).click();
    await expect(payment).toBeHidden();
    await expect(bill()).toContainText('Balance due ₹500');

    // Reload the local database, not only React state, before checking the remaining balance.
    await page.reload();
    await bottomNav().getByRole('button', { name: 'Invoice', exact: true }).click();
    await expect(bill()).toContainText('Balance due ₹500');
    await page.getByRole('button', { name: 'Record Payment', exact: true }).filter({ visible: true }).click();
    await expect(payment.getByLabel('Amount (₹)', { exact: true })).toHaveValue('500');
    await payment.getByRole('button', { name: 'Record Payment', exact: true }).click();
    await expect(payment).toBeHidden();
    await expect(bill()).toContainText(/paid/i);
    await expect(bill()).not.toContainText('Balance due');
    await bottomNav().getByRole('button', { name: 'Quotes', exact: true }).click();
    await page.getByRole('button', { name: /New Quote/i }).click();
    await expect(page.getByRole('dialog', { name: 'New Quotation' })).toBeVisible();
  });
});
