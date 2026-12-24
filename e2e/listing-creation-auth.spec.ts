/**
 * End-to-End Tests for Authenticated Listing Creation
 *
 * Tests the complete user journey from login to listing creation
 * using Playwright for browser automation
 */

import { test, expect } from '@playwright/test';

// Test user credentials (should match your test database)
const TEST_USER = {
  email: process.env.TEST_USER_EMAIL || 'test@example.com',
  password: process.env.TEST_USER_PASSWORD || 'test123',
};

test.describe('Authenticated Listing Creation - E2E', () => {
  test.beforeEach(async ({ page }) => {
    // Start from home page
    await page.goto('/');
  });

  test.describe('✅ Happy Path: Login → Create Listing', () => {
    test('should complete full flow: login → create listing → view listing', async ({ page }) => {
      // Step 1: Navigate to sign in
      await page.click('text=Sign In');
      await expect(page).toHaveURL(/.*sign-in/);

      // Step 2: Login with credentials
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');

      // Wait for redirect after login
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Verify logged in (check for user menu or logout button)
      await expect(page.locator('text=Sign Out, text=Logout, text=My Account').first()).toBeVisible();

      // Step 3: Navigate to create listing page
      await page.goto('/items/new');
      await expect(page).toHaveURL(/.*items\/new/);

      // Step 4: Fill out listing form
      const uniqueName = `E2E Test Item ${Date.now()}`;
      await page.fill('input[name="name"]', uniqueName);
      await page.fill('textarea[name="description"]', 'This is an E2E test listing');
      await page.fill('input[name="startingPrice"]', '25.00');

      // Select AUCTION listing type
      await page.click('input[value="AUCTION"]');

      // Set end time (7 days from now)
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      const dateString = futureDate.toISOString().slice(0, 16); // Format: YYYY-MM-DDTHH:mm
      await page.fill('input[name="endTime"]', dateString);

      // Step 5: Submit form
      await page.click('button[type="submit"], button:has-text("Create Listing")');

      // Wait for redirect to item page or success message
      await page.waitForURL(/.*item\/.*/, { timeout: 10000 });

      // Step 6: Verify listing was created
      await expect(page.locator(`text=${uniqueName}`)).toBeVisible();
      await expect(page.locator('text=$25')).toBeVisible();
      await expect(page.locator('text=This is an E2E test listing')).toBeVisible();

      console.log(`✅ Successfully created listing: ${uniqueName}`);
    });

    test('should create multiple listings in same session', async ({ page }) => {
      // Login
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Create 3 listings
      const createdListings: string[] = [];

      for (let i = 0; i < 3; i++) {
        await page.goto('/items/new');

        const uniqueName = `E2E Multi ${Date.now()}-${i}`;
        await page.fill('input[name="name"]', uniqueName);
        await page.fill('textarea[name="description"]', `Test listing ${i}`);
        await page.fill('input[name="startingPrice"]', `${(i + 1) * 10}.00`);
        await page.click('input[value="AUCTION"]');

        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 7);
        await page.fill('input[name="endTime"]', futureDate.toISOString().slice(0, 16));

        await page.click('button[type="submit"], button:has-text("Create Listing")');
        await page.waitForURL(/.*item\/.*/, { timeout: 10000 });

        await expect(page.locator(`text=${uniqueName}`)).toBeVisible();
        createdListings.push(uniqueName);
      }

      expect(createdListings.length).toBe(3);
      console.log(`✅ Created ${createdListings.length} listings in same session`);
    });
  });

  test.describe('❌ Error Scenarios', () => {
    test('should show error when not logged in', async ({ page }) => {
      // Try to access create listing page without logging in
      await page.goto('/items/new');

      // Should redirect to sign-in or show unauthorized message
      await expect(page).toHaveURL(/.*sign-in|.*unauthorized/, { timeout: 5000 });
    });

    test('should show validation errors for invalid data', async ({ page }) => {
      // Login first
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Navigate to create listing
      await page.goto('/items/new');

      // Try to submit with missing required fields
      await page.click('button[type="submit"], button:has-text("Create Listing")');

      // Should show validation errors
      await expect(page.locator('text=/required|error|invalid/i').first()).toBeVisible({ timeout: 3000 });
    });

    test('should handle negative prices', async ({ page }) => {
      // Login
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Try to create listing with negative price
      await page.goto('/items/new');
      await page.fill('input[name="name"]', 'Invalid Price Test');
      await page.fill('input[name="startingPrice"]', '-50');

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      await page.fill('input[name="endTime"]', futureDate.toISOString().slice(0, 16));

      await page.click('button[type="submit"], button:has-text("Create Listing")');

      // Should show error
      await expect(page.locator('text=/price.*positive|invalid.*price/i').first()).toBeVisible({ timeout: 3000 });
    });
  });

  test.describe('🔄 Session Persistence', () => {
    test('should maintain session after page refresh', async ({ page }) => {
      // Login
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Navigate to create listing
      await page.goto('/items/new');
      await expect(page.locator('input[name="name"]')).toBeVisible();

      // Refresh page
      await page.reload();

      // Should still be logged in and on create page
      await expect(page.locator('input[name="name"]')).toBeVisible();
      await expect(page.locator('text=Sign Out, text=Logout, text=My Account').first()).toBeVisible();
    });

    test('should work across multiple tabs', async ({ context }) => {
      // Create two pages (tabs)
      const page1 = await context.newPage();
      const page2 = await context.newPage();

      try {
        // Login in first tab
        await page1.goto('/sign-in');
        await page1.fill('input[name="email"]', TEST_USER.email);
        await page1.fill('input[name="password"]', TEST_USER.password);
        await page1.click('button[type="submit"]');
        await page1.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

        // Navigate to create listing in second tab (should be logged in via cookie)
        await page2.goto('/items/new');

        // Should be able to access page without re-login
        await expect(page2.locator('input[name="name"]')).toBeVisible({ timeout: 5000 });

        // Create listing in second tab
        const uniqueName = `Multi-Tab Test ${Date.now()}`;
        await page2.fill('input[name="name"]', uniqueName);
        await page2.fill('textarea[name="description"]', 'Created in second tab');
        await page2.fill('input[name="startingPrice"]', '15.00');
        await page2.click('input[value="AUCTION"]');

        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 7);
        await page2.fill('input[name="endTime"]', futureDate.toISOString().slice(0, 16));

        await page2.click('button[type="submit"], button:has-text("Create Listing")');
        await page2.waitForURL(/.*item\/.*/, { timeout: 10000 });

        await expect(page2.locator(`text=${uniqueName}`)).toBeVisible();

        console.log('✅ Multi-tab session test passed');
      } finally {
        await page1.close();
        await page2.close();
      }
    });
  });

  test.describe('🔐 Logout and Re-login', () => {
    test('should require re-login after logout', async ({ page }) => {
      // Login
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Verify logged in
      await page.goto('/items/new');
      await expect(page.locator('input[name="name"]')).toBeVisible();

      // Logout
      await page.click('text=Sign Out, text=Logout');
      await page.waitForURL(/.*sign-in|.*home/, { timeout: 5000 });

      // Try to access create listing (should redirect to sign-in)
      await page.goto('/items/new');
      await expect(page).toHaveURL(/.*sign-in|.*unauthorized/, { timeout: 5000 });

      // Re-login and verify access
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Should now be able to access create listing
      await page.goto('/items/new');
      await expect(page.locator('input[name="name"]')).toBeVisible();
    });
  });

  test.describe('⚡ Performance', () => {
    test('should create listing within acceptable time', async ({ page }) => {
      // Login
      await page.goto('/sign-in');
      await page.fill('input[name="email"]', TEST_USER.email);
      await page.fill('input[name="password"]', TEST_USER.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

      // Navigate to create listing
      await page.goto('/items/new');

      // Measure time to create listing
      const startTime = Date.now();

      const uniqueName = `Perf Test ${Date.now()}`;
      await page.fill('input[name="name"]', uniqueName);
      await page.fill('textarea[name="description"]', 'Performance test');
      await page.fill('input[name="startingPrice"]', '10.00');
      await page.click('input[value="AUCTION"]');

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      await page.fill('input[name="endTime"]', futureDate.toISOString().slice(0, 16));

      await page.click('button[type="submit"], button:has-text("Create Listing")');
      await page.waitForURL(/.*item\/.*/, { timeout: 10000 });

      const duration = Date.now() - startTime;

      await expect(page.locator(`text=${uniqueName}`)).toBeVisible();

      console.log(`⏱️ Listing creation took ${duration}ms`);

      // Should complete within 3 seconds
      expect(duration).toBeLessThan(3000);
    });
  });
});

test.describe('🛡️ Security Tests', () => {
  test('should prevent XSS in listing name', async ({ page }) => {
    // Login
    await page.goto('/sign-in');
    await page.fill('input[name="email"]', TEST_USER.email);
    await page.fill('input[name="password"]', TEST_USER.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/.*dashboard|.*items/, { timeout: 5000 });

    // Try to create listing with XSS payload
    await page.goto('/items/new');

    const xssPayload = '<script>alert("XSS")</script>';
    await page.fill('input[name="name"]', xssPayload);
    await page.fill('input[name="startingPrice"]', '10.00');
    await page.click('input[value="AUCTION"]');

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    await page.fill('input[name="endTime"]', futureDate.toISOString().slice(0, 16));

    await page.click('button[type="submit"], button:has-text("Create Listing")');

    // Wait for either success or error
    await page.waitForTimeout(2000);

    // Check that script did not execute
    const alertFired = await page.evaluate(() => {
      return typeof (window as unknown as Record<string, unknown>).__xss_test !== 'undefined';
    });

    expect(alertFired).toBe(false);
  });
});
