/**
 * End-to-End Tests for Auction Management
 * Tests complete user flows in a browser environment
 *
 * Scenarios:
 * - Create auction flow
 * - Edit auction before start
 * - Delete auction before start
 * - Attempt to edit/delete after auction starts
 * - Place bids and view auction details
 * - Cancel auction
 */

import { test, expect } from '@playwright/test';

// Test configuration
const BASE_URL = 'http://localhost:3000';

test.describe('Auction Creation Flow', () => {
  test('should create a new auction successfully', async ({ page }) => {
    // Navigate to create item page
    await page.goto(`${BASE_URL}/items/new`);

    // Fill in auction details
    await page.fill('input[name="name"]', 'E2E Test Auction');
    await page.fill('textarea[name="description"]', 'This is a test auction created via E2E tests');
    await page.fill('input[name="startingPrice"]', '25');

    // Set listing type to AUCTION
    await page.selectOption('select[name="listingType"]', 'AUCTION');

    // Set end time (7 days from now)
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateTimeString = futureDate.toISOString().slice(0, 16);
    await page.fill('input[name="endTime"]', dateTimeString);

    // Submit form
    await page.click('button[type="submit"]');

    // Wait for redirect to item page
    await page.waitForURL(/\/item\/[a-z0-9-]+/);

    // Verify auction details are displayed
    await expect(page.locator('h1')).toContainText('E2E Test Auction');
    await expect(page.locator('text=/This is a test auction/')).toBeVisible();
    await expect(page.locator('text=/\\$25/')).toBeVisible();
  });

  test('should show validation errors for invalid auction data', async ({ page }) => {
    await page.goto(`${BASE_URL}/items/new`);

    // Try to submit without required fields
    await page.click('button[type="submit"]');

    // Should see validation errors
    await expect(page.locator('text=/required/i')).toBeVisible();
  });

  test('should create free item and auto-convert to BUY_IT_NOW', async ({ page }) => {
    await page.goto(`${BASE_URL}/items/new`);

    await page.fill('input[name="name"]', 'Free E2E Item');
    await page.fill('input[name="startingPrice"]', '0');

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const dateTimeString = futureDate.toISOString().slice(0, 16);
    await page.fill('input[name="endTime"]', dateTimeString);

    await page.click('button[type="submit"]');

    await page.waitForURL(/\/item\/[a-z0-9-]+/);

    // Verify it's a buy-it-now item (free items auto-convert)
    await expect(page.locator('text=/free/i')).toBeVisible();
    await expect(page.locator('text=/\\$0/')).toBeVisible();
  });
});

test.describe('Auction Editing Flow', () => {
  test('should allow editing auction before it starts', async ({ page }) => {
    // Assuming user is logged in and on their auction detail page
    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // Click edit button (should be visible to owner)
    await page.click('button:has-text("Edit")');

    // Should navigate to edit page or show edit form
    await page.fill('input[name="name"]', 'Updated Auction Name');
    await page.fill('textarea[name="description"]', 'Updated description');

    // Save changes
    await page.click('button[type="submit"]:has-text("Save")');

    // Verify changes are reflected
    await expect(page.locator('h1')).toContainText('Updated Auction Name');
    await expect(page.locator('text=/Updated description/')).toBeVisible();
  });

  test('should not show edit button for non-owners', async ({ page, context }) => {
    // Login as different user
    // Navigate to someone else's auction
    await page.goto(`${BASE_URL}/item/other-user-auction-id`);

    // Edit button should not be visible
    await expect(page.locator('button:has-text("Edit")')).not.toBeVisible();
  });

  test('should prevent editing after auction starts', async ({ page }) => {
    // Navigate to an auction that has already started
    await page.goto(`${BASE_URL}/item/started-auction-id`);

    // Edit button should be disabled or not visible
    const editButton = page.locator('button:has-text("Edit")');
    if (await editButton.isVisible()) {
      await expect(editButton).toBeDisabled();
    } else {
      await expect(editButton).not.toBeVisible();
    }
  });
});

test.describe('Auction Deletion Flow', () => {
  test('should allow deleting auction before it starts', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/deletable-auction-id`);

    // Click delete button
    await page.click('button:has-text("Delete")');

    // Confirm deletion in dialog
    page.on('dialog', dialog => dialog.accept());
    await page.waitForEvent('dialog');

    // Should redirect to home or items page
    await page.waitForURL(/\/(items|$)/);

    // Verify auction is gone
    await expect(page).not.toHaveURL(/deletable-auction-id/);
  });

  test('should prevent deletion after auction starts', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/started-auction-id`);

    // Delete button should be disabled or not visible
    const deleteButton = page.locator('button:has-text("Delete")');
    if (await deleteButton.isVisible()) {
      await expect(deleteButton).toBeDisabled();
    } else {
      await expect(deleteButton).not.toBeVisible();
    }
  });
});

test.describe('Bidding Flow', () => {
  test('should place a bid on active auction', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/active-auction-id`);

    // Find and fill bid input
    const bidInput = page.locator('input[name="bidAmount"]');
    await bidInput.fill('50');

    // Submit bid
    await page.click('button:has-text("Place Bid")');

    // Should see success message
    await expect(page.locator('text=/bid placed successfully/i')).toBeVisible();

    // Current price should update
    await expect(page.locator('text=/current.*\\$50/i')).toBeVisible();
  });

  test('should show error when bidding below current price', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/active-auction-id`);

    // Try to bid below current price (assuming current is $50)
    const bidInput = page.locator('input[name="bidAmount"]');
    await bidInput.fill('40');

    await page.click('button:has-text("Place Bid")');

    // Should see error message
    await expect(page.locator('text=/higher than.*current price/i')).toBeVisible();
  });

  test('should not allow owner to bid on own auction', async ({ page }) => {
    // Logged in as auction owner
    await page.goto(`${BASE_URL}/item/own-auction-id`);

    // Bid form should not be visible or should be disabled
    const bidForm = page.locator('form:has(button:has-text("Place Bid"))');
    await expect(bidForm).not.toBeVisible();
  });

  test('should require authentication to bid', async ({ page, context }) => {
    // Clear cookies to simulate logged out state
    await context.clearCookies();

    await page.goto(`${BASE_URL}/item/active-auction-id`);

    // Try to place bid
    await page.click('button:has-text("Place Bid")');

    // Should redirect to login or show login prompt
    await expect(page).toHaveURL(/\/(login|signin)/);
  });
});

test.describe('Auction Cancellation Flow', () => {
  test('should cancel active auction', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/cancellable-auction-id`);

    // Click cancel button
    await page.click('button:has-text("Cancel Auction")');

    // Confirm cancellation
    page.on('dialog', dialog => dialog.accept());
    await page.waitForEvent('dialog');

    // Should see cancelled status
    await expect(page.locator('text=/cancelled/i')).toBeVisible();

    // Cancel button should no longer be visible
    await expect(page.locator('button:has-text("Cancel Auction")')).not.toBeVisible();
  });

  test('should not allow cancelling sold items', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/sold-auction-id`);

    // Cancel button should not be visible
    await expect(page.locator('button:has-text("Cancel Auction")')).not.toBeVisible();
  });
});

test.describe('Auction Viewing', () => {
  test('should display all auction details correctly', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // Verify all key elements are present
    await expect(page.locator('h1')).toBeVisible(); // Title
    await expect(page.locator('text=/description/i')).toBeVisible();
    await expect(page.locator('text=/starting price/i')).toBeVisible();
    await expect(page.locator('text=/current price/i')).toBeVisible();
    await expect(page.locator('text=/ends/i')).toBeVisible(); // End time
  });

  test('should display bid history', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/auction-with-bids-id`);

    // Should see bid history section
    await expect(page.locator('text=/bid history/i')).toBeVisible();

    // Should see individual bids
    await expect(page.locator('[data-testid="bid-item"]')).toHaveCount(3); // Assuming 3 bids
  });

  test('should show different UI for owner vs bidder', async ({ page, context }) => {
    // As owner
    await page.goto(`${BASE_URL}/item/own-auction-id`);
    await expect(page.locator('button:has-text("Edit")')).toBeVisible();
    await expect(page.locator('button:has-text("Delete")')).toBeVisible();

    // Login as different user
    // Navigate to same auction
    await context.clearCookies();
    // Login as bidder...
    await page.goto(`${BASE_URL}/item/own-auction-id`);

    // Should see bid form instead of edit/delete buttons
    await expect(page.locator('button:has-text("Place Bid")')).toBeVisible();
    await expect(page.locator('button:has-text("Edit")')).not.toBeVisible();
  });
});

test.describe('Edge Cases and Error Handling', () => {
  test('should handle auction not found gracefully', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/nonexistent-auction-id`);

    // Should show 404 or error message
    await expect(page.locator('text=/not found/i')).toBeVisible();
  });

  test('should handle network errors during bid placement', async ({ page }) => {
    // Simulate offline mode
    await page.context().setOffline(true);

    await page.goto(`${BASE_URL}/item/active-auction-id`);

    // Try to place bid
    const bidInput = page.locator('input[name="bidAmount"]');
    await bidInput.fill('50');
    await page.click('button:has-text("Place Bid")');

    // Should show error message
    await expect(page.locator('text=/error.*try again/i')).toBeVisible();

    // Re-enable network
    await page.context().setOffline(false);
  });

  test('should handle form validation on auction creation', async ({ page }) => {
    await page.goto(`${BASE_URL}/items/new`);

    // Try various invalid inputs
    await page.fill('input[name="startingPrice"]', '-10'); // Negative price
    await page.click('button[type="submit"]');

    await expect(page.locator('text=/price.*cannot be negative/i')).toBeVisible();

    // Try past end date
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);
    const pastDateString = pastDate.toISOString().slice(0, 16);
    await page.fill('input[name="endTime"]', pastDateString);
    await page.click('button[type="submit"]');

    await expect(page.locator('text=/must be.*future/i')).toBeVisible();
  });

  test('should prevent double-clicking bid button', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/active-auction-id`);

    const bidInput = page.locator('input[name="bidAmount"]');
    await bidInput.fill('50');

    const bidButton = page.locator('button:has-text("Place Bid")');

    // Click twice rapidly
    await bidButton.click();
    await bidButton.click();

    // Should only process one bid
    // Button should be disabled after first click
    await expect(bidButton).toBeDisabled();
  });
});

test.describe('Responsive Design', () => {
  test('should display correctly on mobile devices', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // All elements should still be visible and functional
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('button:has-text("Place Bid")')).toBeVisible();

    // Form should be usable on mobile
    const bidInput = page.locator('input[name="bidAmount"]');
    await bidInput.fill('50');
    await expect(bidInput).toHaveValue('50');
  });

  test('should have accessible navigation on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // Check if mobile menu works
    const menuButton = page.locator('button[aria-label="Menu"]');
    if (await menuButton.isVisible()) {
      await menuButton.click();
      await expect(page.locator('nav')).toBeVisible();
    }
  });
});

test.describe('Accessibility', () => {
  test('should have proper ARIA labels', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // Check for important ARIA attributes
    await expect(page.locator('main[role="main"]')).toBeVisible();
    await expect(page.locator('button[aria-label*="bid"]')).toBeVisible();
  });

  test('should be keyboard navigable', async ({ page }) => {
    await page.goto(`${BASE_URL}/item/test-auction-id`);

    // Tab through interactive elements
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');

    // Should be able to reach and activate bid button
    const focusedElement = await page.locator(':focus');
    await expect(focusedElement).toBeVisible();
  });
});
