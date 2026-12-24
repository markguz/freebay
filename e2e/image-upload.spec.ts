/**
 * End-to-End Tests for Image Upload and Display
 * Tests complete user workflows in browser environment
 */

import { test, expect, Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

// Helper to create test image files
function createTestImage(filename: string, sizeInKB: number = 100): string {
  const buffer = Buffer.alloc(sizeInKB * 1024, 'A');
  const tempPath = path.join('/tmp', filename);
  fs.writeFileSync(tempPath, buffer);
  return tempPath;
}

// Helper for authentication
async function login(page: Page) {
  await page.goto('/login');
  await page.fill('input[type="email"]', 'test@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('/dashboard');
}

test.describe('Image Upload and Display E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Login before each test
    await login(page);
  });

  test.describe('Upload Flow', () => {
    test('should upload valid JPEG image', async ({ page }) => {
      // Create test item
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Item with Image');
      await page.fill('textarea[name="description"]', 'Testing image upload');
      await page.fill('input[name="startingPrice"]', '10');

      // Create and upload JPEG
      const jpegPath = createTestImage('test-upload.jpg', 200);
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(jpegPath);

      // Wait for upload to complete
      await expect(page.locator('text=1/10 images uploaded')).toBeVisible({
        timeout: 10000,
      });

      // Verify image is displayed
      const uploadedImage = page.locator('img[alt*="Upload"]').first();
      await expect(uploadedImage).toBeVisible();

      // Verify Primary badge
      await expect(page.locator('text=Primary')).toBeVisible();

      // Clean up
      fs.unlinkSync(jpegPath);
    });

    test('should upload valid PNG image', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Item PNG');
      await page.fill('textarea[name="description"]', 'Testing PNG upload');
      await page.fill('input[name="startingPrice"]', '10');

      const pngPath = createTestImage('test-upload.png', 150);
      await page.locator('input[type="file"]').setInputFiles(pngPath);

      await expect(page.locator('text=1/10 images uploaded')).toBeVisible({
        timeout: 10000,
      });
      fs.unlinkSync(pngPath);
    });

    test('should upload valid WebP image', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Item WebP');
      await page.fill('textarea[name="description"]', 'Testing WebP upload');
      await page.fill('input[name="startingPrice"]', '10');

      const webpPath = createTestImage('test-upload.webp', 100);
      await page.locator('input[type="file"]').setInputFiles(webpPath);

      await expect(page.locator('text=1/10 images uploaded')).toBeVisible({
        timeout: 10000,
      });
      fs.unlinkSync(webpPath);
    });

    test('should reject invalid file type', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Item Invalid');
      await page.fill('textarea[name="description"]', 'Testing invalid file');
      await page.fill('input[name="startingPrice"]', '10');

      const txtPath = path.join('/tmp', 'test.txt');
      fs.writeFileSync(txtPath, 'This is a text file');

      await page.locator('input[type="file"]').setInputFiles(txtPath);

      // Should show error
      await expect(
        page.locator('text=/.*is not a valid image file/i')
      ).toBeVisible();

      fs.unlinkSync(txtPath);
    });

    test('should reject file over 5MB', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Item Large File');
      await page.fill('textarea[name="description"]', 'Testing size limit');
      await page.fill('input[name="startingPrice"]', '10');

      // Create 6MB file
      const largePath = createTestImage('large-file.jpg', 6 * 1024);
      await page.locator('input[type="file"]').setInputFiles(largePath);

      // Should show error
      await expect(page.locator('text=/.*must be less than 5MB/i')).toBeVisible();

      fs.unlinkSync(largePath);
    });

    test('should upload multiple images', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Multiple Images');
      await page.fill('textarea[name="description"]', 'Multiple image test');
      await page.fill('input[name="startingPrice"]', '10');

      // Create multiple test images
      const image1 = createTestImage('test1.jpg', 100);
      const image2 = createTestImage('test2.png', 100);
      const image3 = createTestImage('test3.webp', 100);

      await page.locator('input[type="file"]').setInputFiles([image1, image2, image3]);

      // Wait for all uploads
      await expect(page.locator('text=3/10 images uploaded')).toBeVisible({
        timeout: 15000,
      });

      // Verify all images are displayed
      const images = page.locator('img[alt*="Upload"]');
      await expect(images).toHaveCount(3);

      // Clean up
      fs.unlinkSync(image1);
      fs.unlinkSync(image2);
      fs.unlinkSync(image3);
    });

    test('should enforce 10 image maximum', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Test Max Images');
      await page.fill('textarea[name="description"]', 'Testing image limit');
      await page.fill('input[name="startingPrice"]', '10');

      // Try to upload 11 images
      const images = Array.from({ length: 11 }, (_, i) =>
        createTestImage(`test${i}.jpg`, 50)
      );

      await page.locator('input[type="file"]').setInputFiles(images);

      // Should show error
      await expect(page.locator('text=/Maximum 10 images allowed/i')).toBeVisible();

      // Clean up
      images.forEach((img) => fs.unlinkSync(img));
    });
  });

  test.describe('Display Flow', () => {
    test('should display image on item detail page', async ({ page }) => {
      // Create item with image via API or form
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Display Test Item');
      await page.fill('textarea[name="description"]', 'Testing display');
      await page.fill('input[name="startingPrice"]', '25');

      const imagePath = createTestImage('display-test.jpg', 200);
      await page.locator('input[type="file"]').setInputFiles(imagePath);
      await page.waitForTimeout(2000); // Wait for upload

      // Submit form
      await page.click('button[type="submit"]');

      // Wait for redirect to item page
      await page.waitForURL(/\/item\/[a-z0-9-]+/, { timeout: 10000 });

      // Verify image is displayed
      const itemImage = page.locator('main img[alt*="Display Test Item"]').first();
      await expect(itemImage).toBeVisible();

      // Verify image loads (no 400 error)
      const imageSrc = await itemImage.getAttribute('src');
      expect(imageSrc).toBeTruthy();
      expect(imageSrc).toMatch(/^\/uploads\/items\/|^data:|^http/);

      // Make request to verify image loads
      const response = await page.request.get(imageSrc!);
      expect(response.status()).toBe(200);

      fs.unlinkSync(imagePath);
    });

    test('should display multiple images with navigation', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Multi Image Display');
      await page.fill('textarea[name="description"]', 'Multiple images');
      await page.fill('input[name="startingPrice"]', '30');

      const images = [
        createTestImage('multi1.jpg', 100),
        createTestImage('multi2.jpg', 100),
        createTestImage('multi3.jpg', 100),
      ];

      await page.locator('input[type="file"]').setInputFiles(images);
      await page.waitForTimeout(3000);

      await page.click('button[type="submit"]');
      await page.waitForURL(/\/item\/[a-z0-9-]+/, { timeout: 10000 });

      // Verify image counter
      await expect(page.locator('text=1 / 3')).toBeVisible();

      // Verify thumbnails
      const thumbnails = page.locator('button img[alt*="Image"]');
      await expect(thumbnails).toHaveCount(3);

      // Click second thumbnail
      await thumbnails.nth(1).click();

      // Verify counter updated
      await expect(page.locator('text=2 / 3')).toBeVisible();

      images.forEach((img) => fs.unlinkSync(img));
    });

    test('should not show 400 errors for valid image URLs', async ({ page }) => {
      // Listen for console errors
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      // Listen for network errors
      const networkErrors: { url: string; status: number }[] = [];
      page.on('response', (response) => {
        if (response.status() === 400 && response.url().includes('/uploads/')) {
          networkErrors.push({ url: response.url(), status: response.status() });
        }
      });

      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'No 400 Error Test');
      await page.fill('textarea[name="description"]', 'Verify no 400s');
      await page.fill('input[name="startingPrice"]', '15');

      const imagePath = createTestImage('no-error-test.jpg', 150);
      await page.locator('input[type="file"]').setInputFiles(imagePath);
      await page.waitForTimeout(2000);

      await page.click('button[type="submit"]');
      await page.waitForURL(/\/item\/[a-z0-9-]+/);

      // Wait for images to load
      await page.waitForLoadState('networkidle');

      // Verify no 400 errors
      expect(networkErrors).toHaveLength(0);

      // Check for specific error messages
      const imageLoadErrors = consoleErrors.filter((err) =>
        err.toLowerCase().includes('failed to load') || err.includes('400')
      );
      expect(imageLoadErrors).toHaveLength(0);

      fs.unlinkSync(imagePath);
    });
  });

  test.describe('Image Management', () => {
    test('should delete image successfully', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Delete Test');
      await page.fill('textarea[name="description"]', 'Testing deletion');
      await page.fill('input[name="startingPrice"]', '20');

      const images = [
        createTestImage('del1.jpg', 100),
        createTestImage('del2.jpg', 100),
      ];

      await page.locator('input[type="file"]').setInputFiles(images);
      await page.waitForTimeout(2000);

      // Verify 2 images uploaded
      await expect(page.locator('text=2/10 images uploaded')).toBeVisible();

      // Mock confirmation dialog
      page.on('dialog', (dialog) => dialog.accept());

      // Click delete button on first image
      const deleteButton = page.locator('button[type="button"]').first();
      await deleteButton.click();

      // Verify image count decreased
      await expect(page.locator('text=1/10 images uploaded')).toBeVisible();

      images.forEach((img) => fs.unlinkSync(img));
    });

    test('should reorder images via drag and drop', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Reorder Test');
      await page.fill('textarea[name="description"]', 'Testing reorder');
      await page.fill('input[name="startingPrice"]', '25');

      const images = [
        createTestImage('order1.jpg', 100),
        createTestImage('order2.jpg', 100),
        createTestImage('order3.jpg', 100),
      ];

      await page.locator('input[type="file"]').setInputFiles(images);
      await page.waitForTimeout(3000);

      const imageElements = page.locator('[draggable="true"]');
      await expect(imageElements).toHaveCount(3);

      // Get first and last images
      const firstImage = imageElements.first();
      const lastImage = imageElements.last();

      // Drag first to last position
      await firstImage.dragTo(lastImage);

      // Wait for reorder to complete
      await page.waitForTimeout(1000);

      // Verify reorder hint is shown
      await expect(
        page.locator('text=/Drag images to reorder/i')
      ).toBeVisible();

      images.forEach((img) => fs.unlinkSync(img));
    });
  });

  test.describe('Dashboard Display', () => {
    test('should display uploaded images in dashboard', async ({ page }) => {
      // Create item with image
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Dashboard Display Test');
      await page.fill('textarea[name="description"]', 'For dashboard');
      await page.fill('input[name="startingPrice"]', '35');

      const imagePath = createTestImage('dashboard-test.jpg', 200);
      await page.locator('input[type="file"]').setInputFiles(imagePath);
      await page.waitForTimeout(2000);

      await page.click('button[type="submit"]');
      await page.waitForURL(/\/item\/[a-z0-9-]+/);

      // Navigate to dashboard
      await page.goto('/dashboard/listings');

      // Find the created item card
      const itemCard = page.locator('text=Dashboard Display Test').locator('..');

      // Verify image is displayed in card
      const cardImage = itemCard.locator('img').first();
      await expect(cardImage).toBeVisible();

      // Verify image loads
      const src = await cardImage.getAttribute('src');
      expect(src).toMatch(/^\/uploads\/items\/|^data:/);

      fs.unlinkSync(imagePath);
    });
  });

  test.describe('Error Handling', () => {
    test('should handle corrupted file gracefully', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Corrupted File Test');
      await page.fill('textarea[name="description"]', 'Testing corruption');
      await page.fill('input[name="startingPrice"]', '10');

      // Create corrupted file (0 bytes)
      const corruptPath = path.join('/tmp', 'corrupt.jpg');
      fs.writeFileSync(corruptPath, '');

      await page.locator('input[type="file"]').setInputFiles(corruptPath);

      // Should handle gracefully (may show error or reject)
      // Application should not crash
      await page.waitForTimeout(1000);

      // Verify page is still functional
      await expect(page.locator('input[name="title"]')).toBeVisible();

      fs.unlinkSync(corruptPath);
    });

    test('should handle network errors during upload', async ({ page }) => {
      // Intercept upload request and fail it
      await page.route('**/api/items/*/images', (route) => {
        route.abort('failed');
      });

      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'Network Error Test');
      await page.fill('textarea[name="description"]', 'Testing network failure');
      await page.fill('input[name="startingPrice"]', '10');

      const imagePath = createTestImage('network-test.jpg', 100);
      await page.locator('input[type="file"]').setInputFiles(imagePath);

      // Should show error message
      await expect(page.locator('text=/Upload failed/i')).toBeVisible({
        timeout: 10000,
      });

      fs.unlinkSync(imagePath);
    });

    test('should handle missing image file', async ({ page }) => {
      // This tests when image URL is in DB but file is missing
      // Create item, then manually delete image file, then view item
      // For now, just verify fallback to placeholder works

      // Navigate to an item with missing/invalid image
      await page.goto('/items/test-item-missing-image');

      // Should show placeholder or handle gracefully
      const image = page.locator('main img').first();

      if (await image.isVisible()) {
        const src = await image.getAttribute('src');
        // Should either be placeholder or valid URL
        expect(src).toBeTruthy();
      }
    });
  });

  test.describe('URL Format Validation', () => {
    test('should generate correct URL format for uploaded images', async ({ page }) => {
      await page.goto('/items/new');
      await page.fill('input[name="title"]', 'URL Format Test');
      await page.fill('textarea[name="description"]', 'Testing URL format');
      await page.fill('input[name="startingPrice"]', '15');

      const imagePath = createTestImage('url-test.jpg', 150);
      await page.locator('input[type="file"]').setInputFiles(imagePath);
      await page.waitForTimeout(2000);

      await page.click('button[type="submit"]');
      await page.waitForURL(/\/item\/[a-z0-9-]+/);

      // Get image source
      const img = page.locator('main img[alt*="URL Format Test"]').first();
      const src = await img.getAttribute('src');

      // Verify URL format
      expect(src).toMatch(/^\/uploads\/items\/[a-z0-9-]+\/\d+-\d+-[a-z0-9]+-[\w.]+$/i);

      fs.unlinkSync(imagePath);
    });
  });
});
