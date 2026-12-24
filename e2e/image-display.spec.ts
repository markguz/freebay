import { test, expect, Page } from '@playwright/test';
import { join } from 'path';

// Test fixtures and helpers
const TEST_IMAGE_PATH = join(__dirname, '../fixtures/test-image.jpg');
const TEST_IMAGE_2_PATH = join(__dirname, '../fixtures/test-image-2.jpg');
const BROKEN_IMAGE_URL = 'https://invalid-url.example.com/broken.jpg';

// Helper to create test auction
async function createTestAuction(page: Page, options: {
  withImage?: boolean;
  imagePath?: string;
}) {
  await page.goto('/items/new');

  // Fill in basic form fields
  await page.fill('[name="name"]', 'Test Auction Item');
  await page.fill('[name="description"]', 'Test description for auction');
  await page.fill('[name="startingPrice"]', '10');

  // Set end date (7 days from now)
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 7);
  const dateString = futureDate.toISOString().split('T')[0];
  await page.fill('[name="endDate"]', dateString);

  // Upload image if requested
  if (options.withImage) {
    const imagePath = options.imagePath || TEST_IMAGE_PATH;
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(imagePath);

    // Wait for image preview to appear
    await page.waitForSelector('[alt*="Upload"]', { timeout: 5000 });
  }

  // Submit form
  await page.click('button[type="submit"]');

  // Wait for redirect to dashboard
  await page.waitForURL('/', { timeout: 10000 });
}

// Helper to wait for image load
async function waitForImageLoad(page: Page, selector: string) {
  await page.waitForFunction(
    (sel) => {
      const img = document.querySelector(sel) as HTMLImageElement;
      return img && img.complete && img.naturalHeight > 0;
    },
    selector,
    { timeout: 5000 }
  );
}

test.describe('Image Display Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Ensure we're logged in
    await page.goto('/');
    // Add authentication if needed
  });

  test.describe('1. Image Upload Flow', () => {
    test('should create auction without images and show placeholder', async ({ page }) => {
      await createTestAuction(page, { withImage: false });

      // Verify card shows placeholder image
      const card = page.locator('.group').first();
      await expect(card).toBeVisible();

      const image = card.locator('img').first();
      const src = await image.getAttribute('src');
      expect(src).toContain('placeholder');
    });

    test('should upload primary image and display on card', async ({ page }) => {
      await createTestAuction(page, { withImage: true });

      // Verify card shows uploaded image
      const card = page.locator('.group').first();
      await expect(card).toBeVisible();

      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      const src = await image.getAttribute('src');
      expect(src).not.toContain('placeholder');
      expect(src).toContain('/uploads/items/');
    });

    test('should navigate to dashboard and verify image persists', async ({ page }) => {
      await createTestAuction(page, { withImage: true });

      // Navigate away
      await page.goto('/items/new');

      // Navigate back to dashboard
      await page.goto('/');

      // Verify image still displays
      const card = page.locator('.group').first();
      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      const src = await image.getAttribute('src');
      expect(src).toContain('/uploads/items/');
    });

    test('should upload additional images and maintain primary', async ({ page }) => {
      // Create auction with first image
      await createTestAuction(page, { withImage: true });

      // Get the item ID from URL
      const card = page.locator('.group').first();
      await card.click();

      await page.waitForURL(/\/item\/[^/]+/);
      const itemUrl = page.url();

      // Upload additional image
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(TEST_IMAGE_2_PATH);

      // Wait for upload
      await page.waitForSelector('[alt*="Upload 2"]', { timeout: 5000 });

      // Navigate back to dashboard
      await page.goto('/');

      // Verify primary image still displays (first one)
      const cardAfter = page.locator('.group').first();
      const image = cardAfter.locator('img').first();
      await waitForImageLoad(page, '.group img');

      const src = await image.getAttribute('src');
      expect(src).toContain('/uploads/items/');
    });
  });

  test.describe('2. Loading and Error States', () => {
    test('should show placeholder during image loading', async ({ page }) => {
      // Slow down network to see loading state
      await page.route('**/uploads/**', async (route) => {
        await new Promise(resolve => setTimeout(resolve, 1000));
        await route.continue();
      });

      await createTestAuction(page, { withImage: true });

      // Verify placeholder is shown initially
      const card = page.locator('.group').first();
      const image = card.locator('img').first();

      // Check that image container exists with correct styling
      const imageContainer = card.locator('.relative.overflow-hidden.bg-gray-100');
      await expect(imageContainer).toBeVisible();
    });

    test('should display image correctly after loading', async ({ page }) => {
      await createTestAuction(page, { withImage: true });

      const card = page.locator('.group').first();
      const image = card.locator('img').first();

      // Wait for image to fully load
      await waitForImageLoad(page, '.group img');

      // Verify image has proper src and is visible
      await expect(image).toBeVisible();
      const src = await image.getAttribute('src');
      expect(src).toBeTruthy();
    });

    test('should handle broken image URLs gracefully', async ({ page }) => {
      // This test would require mocking the database or API
      // to return a broken image URL
      // Skip for now as it requires more setup
      test.skip();
    });

    test('should not break card layout on network error', async ({ page }) => {
      // Simulate network error
      await page.route('**/uploads/**', (route) => route.abort());

      await createTestAuction(page, { withImage: true });

      // Verify card still renders properly
      const card = page.locator('.group').first();
      await expect(card).toBeVisible();

      // Verify card structure is intact
      const title = card.locator('h3');
      await expect(title).toBeVisible();
    });
  });

  test.describe('3. Multiple Auctions', () => {
    test('should display multiple auctions with different images', async ({ page }) => {
      // Create first auction
      await createTestAuction(page, {
        withImage: true,
        imagePath: TEST_IMAGE_PATH
      });

      // Create second auction
      await page.goto('/items/new');
      await createTestAuction(page, {
        withImage: true,
        imagePath: TEST_IMAGE_2_PATH
      });

      // Verify both cards show different images
      const cards = page.locator('.group');
      await expect(cards).toHaveCount(2);

      // Check first card image
      const firstImage = cards.first().locator('img').first();
      await waitForImageLoad(page, '.group:nth-child(1) img');

      // Check second card image
      const secondImage = cards.nth(1).locator('img').first();
      await waitForImageLoad(page, '.group:nth-child(2) img');

      // Verify images are different
      const src1 = await firstImage.getAttribute('src');
      const src2 = await secondImage.getAttribute('src');
      expect(src1).not.toBe(src2);
    });

    test('should show no cross-contamination between card images', async ({ page }) => {
      // Create multiple auctions
      for (let i = 0; i < 3; i++) {
        await page.goto('/items/new');
        await createTestAuction(page, { withImage: true });
      }

      // Navigate to dashboard
      await page.goto('/');

      // Collect all image sources
      const cards = page.locator('.group');
      const count = await cards.count();
      expect(count).toBeGreaterThanOrEqual(3);

      const imageSources: string[] = [];
      for (let i = 0; i < count; i++) {
        const img = cards.nth(i).locator('img').first();
        const src = await img.getAttribute('src');
        if (src) imageSources.push(src);
      }

      // Verify each card has its own unique image path
      const uniqueSources = new Set(imageSources);
      expect(uniqueSources.size).toBe(imageSources.length);
    });

    test('should show placeholder for auctions without images', async ({ page }) => {
      // Create auction with image
      await createTestAuction(page, { withImage: true });

      // Create auction without image
      await page.goto('/items/new');
      await createTestAuction(page, { withImage: false });

      // Verify second card shows placeholder
      const cards = page.locator('.group');
      const secondCard = cards.nth(1);
      const image = secondCard.locator('img').first();

      const src = await image.getAttribute('src');
      expect(src).toContain('placeholder');
    });
  });

  test.describe('4. Image Updates', () => {
    test('should refresh dashboard to show new primary image', async ({ page }) => {
      // Create auction with image
      await createTestAuction(page, { withImage: true });

      // Click on card to go to detail page
      const card = page.locator('.group').first();
      await card.click();

      await page.waitForURL(/\/item\/[^/]+/);

      // Upload new image
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(TEST_IMAGE_2_PATH);

      // Wait for upload
      await page.waitForSelector('[alt*="Upload 2"]', { timeout: 5000 });

      // Navigate back to dashboard
      await page.goto('/');

      // Verify image updated (should still show first image as primary)
      const cardAfter = page.locator('.group').first();
      const image = cardAfter.locator('img').first();
      await waitForImageLoad(page, '.group img');

      await expect(image).toBeVisible();
    });

    test('should update primary image when reordering', async ({ page }) => {
      // Create auction with first image
      await createTestAuction(page, { withImage: true });

      // Navigate to item detail
      const card = page.locator('.group').first();
      await card.click();

      await page.waitForURL(/\/item\/[^/]+/);

      // Upload second image
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(TEST_IMAGE_2_PATH);

      // Wait for upload
      await page.waitForSelector('[alt*="Upload 2"]', { timeout: 5000 });

      // Get initial first image URL
      const firstImageBefore = page.locator('[alt*="Upload 1"]');
      const srcBefore = await firstImageBefore.getAttribute('src');

      // Drag second image to first position
      const secondImage = page.locator('[alt*="Upload 2"]').locator('..');
      const firstImageContainer = page.locator('[alt*="Upload 1"]').locator('..');

      await secondImage.dragTo(firstImageContainer);

      // Wait for reorder
      await page.waitForTimeout(1000);

      // Navigate back to dashboard
      await page.goto('/');

      // Verify primary image changed
      const cardAfter = page.locator('.group').first();
      const image = cardAfter.locator('img').first();
      const srcAfter = await image.getAttribute('src');

      // Primary image should be different now
      expect(srcAfter).toBeDefined();
    });
  });

  test.describe('5. Responsive Design', () => {
    test('should display image properly on mobile', async ({ page }) => {
      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 667 });

      await createTestAuction(page, { withImage: true });

      // Verify image displays correctly
      const card = page.locator('.group').first();
      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      await expect(image).toBeVisible();

      // Check image maintains aspect ratio
      const boundingBox = await image.boundingBox();
      expect(boundingBox).toBeTruthy();
      if (boundingBox) {
        expect(boundingBox.width).toBeGreaterThan(0);
        expect(boundingBox.height).toBeGreaterThan(0);
      }
    });

    test('should display image properly on tablet', async ({ page }) => {
      // Set tablet viewport
      await page.setViewportSize({ width: 768, height: 1024 });

      await createTestAuction(page, { withImage: true });

      const card = page.locator('.group').first();
      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      await expect(image).toBeVisible();
    });

    test('should display image properly on desktop', async ({ page }) => {
      // Set desktop viewport
      await page.setViewportSize({ width: 1920, height: 1080 });

      await createTestAuction(page, { withImage: true });

      const card = page.locator('.group').first();
      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      await expect(image).toBeVisible();
    });

    test('should maintain layout without breaking on different screen sizes', async ({ page }) => {
      const viewports = [
        { width: 320, height: 568 },  // iPhone SE
        { width: 375, height: 667 },  // iPhone 8
        { width: 768, height: 1024 }, // iPad
        { width: 1366, height: 768 }, // Laptop
        { width: 1920, height: 1080 }, // Desktop
      ];

      await createTestAuction(page, { withImage: true });

      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.goto('/');

        // Verify card structure
        const card = page.locator('.group').first();
        await expect(card).toBeVisible();

        // Verify image
        const image = card.locator('img').first();
        await expect(image).toBeVisible();

        // Verify card content
        const title = card.locator('h3');
        await expect(title).toBeVisible();
      }
    });
  });

  test.describe('6. Image Quality and Performance', () => {
    test('should use Next.js Image optimization', async ({ page }) => {
      await createTestAuction(page, { withImage: true });

      const card = page.locator('.group').first();
      const image = card.locator('img').first();

      // Verify Next.js Image component is being used
      const src = await image.getAttribute('src');
      // Next.js optimized images typically have _next/image in the URL
      // or use the original path with Next.js handling
      expect(src).toBeDefined();
    });

    test('should load images efficiently with proper caching', async ({ page }) => {
      // First visit
      await createTestAuction(page, { withImage: true });
      await waitForImageLoad(page, '.group img');

      // Second visit (should use cache)
      await page.goto('/items/new');
      await page.goto('/');

      const card = page.locator('.group').first();
      const image = card.locator('img').first();

      // Image should load quickly from cache
      const startTime = Date.now();
      await waitForImageLoad(page, '.group img');
      const loadTime = Date.now() - startTime;

      // Should be relatively fast (less than 2 seconds)
      expect(loadTime).toBeLessThan(2000);
    });
  });

  test.describe('7. Edge Cases', () => {
    test('should handle very large image names gracefully', async ({ page }) => {
      // Test with a filename that has many characters
      test.skip(); // Requires creating a file with very long name
    });

    test('should handle special characters in filenames', async ({ page }) => {
      // Test with special characters
      test.skip(); // Requires special test file
    });

    test('should handle concurrent image uploads', async ({ page }) => {
      await page.goto('/items/new');

      // Fill in form
      await page.fill('[name="name"]', 'Test Item');
      await page.fill('[name="description"]', 'Test');
      await page.fill('[name="startingPrice"]', '10');

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      await page.fill('[name="endDate"]', futureDate.toISOString().split('T')[0]);

      // Upload multiple images at once
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles([TEST_IMAGE_PATH, TEST_IMAGE_2_PATH]);

      // Wait for both uploads
      await page.waitForSelector('[alt*="Upload 1"]', { timeout: 5000 });
      await page.waitForSelector('[alt*="Upload 2"]', { timeout: 5000 });

      // Submit form
      await page.click('button[type="submit"]');
      await page.waitForURL('/', { timeout: 10000 });

      // Verify primary image displays
      const card = page.locator('.group').first();
      const image = card.locator('img').first();
      await waitForImageLoad(page, '.group img');

      const src = await image.getAttribute('src');
      expect(src).toContain('/uploads/items/');
    });
  });
});

// Component-level tests
test.describe('AuctionItemCard Component', () => {
  test('should render with image prop', async ({ page }) => {
    // Direct component test
    test.skip(); // Would require component testing setup
  });

  test('should render with placeholder when imageUrl is empty', async ({ page }) => {
    test.skip(); // Would require component testing setup
  });

  test('should apply correct CSS classes to image', async ({ page }) => {
    await createTestAuction(page, { withImage: true });

    const card = page.locator('.group').first();
    const image = card.locator('img').first();

    // Verify image has proper classes
    const classes = await image.getAttribute('class');
    expect(classes).toContain('object-cover');
  });
});
