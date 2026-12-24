/**
 * End-to-End tests for the listing creation flow.
 *
 * Covers:
 *   - Unauthenticated access (redirect / blocked)
 *   - Login + create auction (happy path)
 *   - Listing-type variants: AUCTION, BUY_IT_NOW, BOTH
 *   - Free item auto-conversion to BUY_IT_NOW
 *   - Duration presets vs. custom end time
 *   - Image URL field path (skips file upload — covered by image-upload specs)
 *   - Client-side validation (missing image)
 *   - Server-side validation (invalid Buy-It-Now pricing)
 *
 * Test credentials are read from TEST_USER_EMAIL / TEST_USER_PASSWORD.
 * The user must have CREATE_LISTING permission (SELLER or ADMIN role).
 */

import { test, expect, type Page } from '@playwright/test';

const TEST_USER = {
  email: process.env.TEST_USER_EMAIL || 'test@example.com',
  password: process.env.TEST_USER_PASSWORD || 'test123',
};

const PLACEHOLDER_IMAGE = 'https://via.placeholder.com/300';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(TEST_USER.email);
  await page.getByLabel('Password').fill(TEST_USER.password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  // signIn() calls router.push('/') on success. Wait for the header to show
  // the logout button — that's the authoritative "logged in" signal.
  await expect(
    page.getByRole('button', { name: /logout/i }).first()
  ).toBeVisible({ timeout: 10000 });
}

async function goToNewItemForm(page: Page) {
  await page.goto('/items/new');
  await expect(
    page.getByRole('heading', { name: 'List a New Item' })
  ).toBeVisible();
}

function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

test.describe('Listing creation — unauthenticated', () => {
  test('shows loading spinner and never reveals the form when logged out', async ({ page }) => {
    await page.goto('/items/new');

    // The new-item page short-circuits to a spinner for unauthenticated users.
    // The form's "Item Name" input must NOT appear.
    await expect(page.getByPlaceholder('Item Name')).toHaveCount(0);

    // Page should not redirect us elsewhere automatically — spinner persists.
    // We assert the URL is still /items/new and the submit button is absent.
    await expect(page).toHaveURL(/\/items\/new$/);
    await expect(
      page.getByRole('button', { name: /list .*item/i })
    ).toHaveCount(0);
  });
});

test.describe('Listing creation — happy path', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('creates an AUCTION listing and lands on the item detail page', async ({ page }) => {
    await goToNewItemForm(page);

    const name = uniqueName('E2E Auction');
    const description = 'Auction listing created by Playwright e2e';

    await page.getByPlaceholder('Item Name').fill(name);
    await page.getByPlaceholder('Description').fill(description);
    await page.getByPlaceholder('0.00').fill('25.00');

    // Listing type defaults to AUCTION — set explicitly to be deterministic.
    await page.getByLabel('Listing Type').selectOption('AUCTION');

    // imageUrl is the cheapest happy-path image source (no file upload).
    await page.getByPlaceholder('https://example.com/image.jpg').fill(PLACEHOLDER_IMAGE);

    // Duration preset defaults to 1 week and end time is auto-populated.
    // Leave both untouched.

    await page.getByRole('button', { name: /^list item$/i }).click();

    await page.waitForURL(/\/item\/[^/]+$/, { timeout: 15000 });

    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByText(description)).toBeVisible();
    await expect(page.getByText('$25.00')).toBeVisible();
  });

  test('creates a BUY_IT_NOW listing with a buy-it-now price', async ({ page }) => {
    await goToNewItemForm(page);

    const name = uniqueName('E2E BIN');

    await page.getByPlaceholder('Item Name').fill(name);
    await page.getByPlaceholder('Description').fill('Buy it now listing');
    await page.getByPlaceholder('0.00').fill('50.00');
    await page.getByLabel('Listing Type').selectOption('BUY_IT_NOW');

    // BIN price input appears conditionally; it has placeholder "99.99".
    await page.getByPlaceholder('99.99').fill('75.00');
    await page.getByPlaceholder('https://example.com/image.jpg').fill(PLACEHOLDER_IMAGE);

    // Submit button label changes for paid BIN items.
    await page.getByRole('button', { name: /list buy it now item/i }).click();

    await page.waitForURL(/\/item\/[^/]+$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('creates a BOTH listing (auction + buy it now)', async ({ page }) => {
    await goToNewItemForm(page);

    const name = uniqueName('E2E Both');

    await page.getByPlaceholder('Item Name').fill(name);
    await page.getByPlaceholder('Description').fill('Auction with BIN option');
    await page.getByPlaceholder('0.00').fill('20.00');
    await page.getByLabel('Listing Type').selectOption('BOTH');

    // BOTH requires buyItNowPrice > startingPrice.
    await page.getByPlaceholder('99.99').fill('100.00');
    await page.getByPlaceholder('https://example.com/image.jpg').fill(PLACEHOLDER_IMAGE);

    await page.getByRole('button', { name: /^list item$/i }).click();

    await page.waitForURL(/\/item\/[^/]+$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByText('$20.00')).toBeVisible();
  });

  test('auto-converts a free item (price 0) to BUY_IT_NOW and disables the listing-type selector', async ({ page }) => {
    await goToNewItemForm(page);

    const name = uniqueName('E2E Free');

    await page.getByPlaceholder('Item Name').fill(name);
    await page.getByPlaceholder('Description').fill('Free giveaway');
    await page.getByPlaceholder('0.00').fill('0');

    // The selector is replaced by an info panel — no <select> remains visible.
    await expect(page.getByText(/free item.*buy it now/i)).toBeVisible();
    await expect(page.getByLabel('Listing Type')).toHaveCount(0);

    await page.getByPlaceholder('https://example.com/image.jpg').fill(PLACEHOLDER_IMAGE);

    await page.getByRole('button', { name: /^list item$/i }).click();

    await page.waitForURL(/\/item\/[^/]+$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('switching duration preset to "1 Day" updates the end-time field', async ({ page }) => {
    await goToNewItemForm(page);

    const endTimeInput = page.locator('input[type="datetime-local"]');

    // Default preset is 1 week — capture the populated value first.
    const initial = await endTimeInput.inputValue();
    expect(initial).not.toBe('');

    await page.getByLabel(/auction duration|item duration/i).selectOption('1day');

    // After switching to 1day, end time should differ from the 1-week default.
    await expect.poll(async () => endTimeInput.inputValue()).not.toBe(initial);
  });

  test('selecting "Custom" enables manual end-time entry', async ({ page }) => {
    await goToNewItemForm(page);

    const endTimeInput = page.locator('input[type="datetime-local"]');
    await expect(endTimeInput).toBeDisabled();

    await page.getByLabel(/auction duration|item duration/i).selectOption('custom');
    await expect(endTimeInput).toBeEnabled();

    const custom = new Date();
    custom.setDate(custom.getDate() + 3);
    custom.setSeconds(0, 0);
    const customStr = custom.toISOString().slice(0, 16);
    await endTimeInput.fill(customStr);
    await expect(endTimeInput).toHaveValue(customStr);
  });
});

test.describe('Listing creation — validation', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('shows an error when no image is provided (neither upload nor URL)', async ({ page }) => {
    await goToNewItemForm(page);

    await page.getByPlaceholder('Item Name').fill(uniqueName('NoImage'));
    await page.getByPlaceholder('Description').fill('Missing image');
    await page.getByPlaceholder('0.00').fill('10.00');
    await page.getByLabel('Listing Type').selectOption('AUCTION');

    await page.getByRole('button', { name: /^list item$/i }).click();

    await expect(
      page.getByText(/upload at least one image or provide an image url/i)
    ).toBeVisible();

    // URL must not have changed — we should still be on the form.
    await expect(page).toHaveURL(/\/items\/new$/);
  });

  test('rejects BOTH listing where buyItNowPrice <= startingPrice', async ({ page }) => {
    await goToNewItemForm(page);

    // Capture the alert the page raises on API failure.
    let alertMessage: string | null = null;
    page.on('dialog', async (dialog) => {
      alertMessage = dialog.message();
      await dialog.dismiss();
    });

    await page.getByPlaceholder('Item Name').fill(uniqueName('BadBIN'));
    await page.getByPlaceholder('Description').fill('BIN must be > starting');
    await page.getByPlaceholder('0.00').fill('50.00');
    await page.getByLabel('Listing Type').selectOption('BOTH');
    await page.getByPlaceholder('99.99').fill('25.00'); // invalid: < starting
    await page.getByPlaceholder('https://example.com/image.jpg').fill(PLACEHOLDER_IMAGE);

    await page.getByRole('button', { name: /^list item$/i }).click();

    // Wait for the alert dialog to have fired.
    await expect.poll(() => alertMessage, { timeout: 5000 }).not.toBeNull();
    expect(alertMessage).toMatch(/failed to create item/i);

    // Should remain on the form, not navigate to /item/[id].
    await expect(page).toHaveURL(/\/items\/new$/);
  });
});
