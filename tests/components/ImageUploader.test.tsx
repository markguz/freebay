/**
 * Unit Tests for ImageUploader Component
 * Tests client-side validation, file handling, and UI interactions
 */

import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImageUploader } from '@/components/ImageUploader';

// Mock fetch
global.fetch = jest.fn();

describe('ImageUploader Component', () => {
  const mockOnUploadSuccess = jest.fn();
  const mockOnError = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockReset();
  });

  describe('Rendering', () => {
    it('should render upload button when no images', () => {
      render(
        <ImageUploader
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      expect(screen.getByText(/Click to upload or drag and drop/i)).toBeInTheDocument();
      expect(screen.getByText(/PNG, JPG, GIF or WebP/i)).toBeInTheDocument();
    });

    it('should show image count', () => {
      const currentImages = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          currentImages={currentImages}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      expect(screen.getByText('2/10 images uploaded')).toBeInTheDocument();
    });

    it('should hide upload button when at max images', () => {
      const maxImages = Array.from({ length: 10 }, (_, i) => ({
        id: `img${i}`,
        url: `/test${i}.jpg`,
        order: i,
      }));

      render(
        <ImageUploader
          currentImages={maxImages}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
          maxImages={10}
        />
      );

      expect(screen.queryByText(/Click to upload/i)).not.toBeInTheDocument();
    });

    it('should display uploaded images', () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const displayedImages = screen.getAllByAltText(/Upload \d+/);
      expect(displayedImages).toHaveLength(2);
    });

    it('should mark first image as primary', () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      expect(screen.getByText('Primary')).toBeInTheDocument();
    });
  });

  describe('File Validation - Client Side', () => {
    it('should accept valid JPEG file', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          images: [{ id: 'img1', url: '/test.jpg', order: 0 }],
        }),
      });

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(mockOnError).not.toHaveBeenCalled();
      });
    });

    it('should accept valid PNG file', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const pngFile = new File(['image'], 'test.png', { type: 'image/png' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          images: [{ id: 'img1', url: '/test.png', order: 0 }],
        }),
      });

      fireEvent.change(input, { target: { files: [pngFile] } });

      await waitFor(() => {
        expect(mockOnError).not.toHaveBeenCalled();
      });
    });

    it('should accept valid WebP file', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const webpFile = new File(['image'], 'test.webp', { type: 'image/webp' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          images: [{ id: 'img1', url: '/test.webp', order: 0 }],
        }),
      });

      fireEvent.change(input, { target: { files: [webpFile] } });

      await waitFor(() => {
        expect(mockOnError).not.toHaveBeenCalled();
      });
    });

    it('should reject non-image file', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const textFile = new File(['text'], 'test.txt', { type: 'text/plain' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [textFile] } });

      await waitFor(() => {
        expect(mockOnError).toHaveBeenCalledWith('test.txt is not a valid image file');
      });
    });

    it('should reject file over 5MB', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      // Create a 6MB file
      const largeFile = new File([new ArrayBuffer(6 * 1024 * 1024)], 'large.jpg', {
        type: 'image/jpeg',
      });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [largeFile] } });

      await waitFor(() => {
        expect(mockOnError).toHaveBeenCalledWith('large.jpg must be less than 5MB');
      });
    });

    it('should reject when exceeding max image limit', async () => {
      const existingImages = Array.from({ length: 9 }, (_, i) => ({
        id: `img${i}`,
        url: `/test${i}.jpg`,
        order: i,
      }));

      const { container } = render(
        <ImageUploader
          itemId="item1"
          currentImages={existingImages}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
          maxImages={10}
        />
      );

      const files = [
        new File(['1'], 'test1.jpg', { type: 'image/jpeg' }),
        new File(['2'], 'test2.jpg', { type: 'image/jpeg' }),
      ];
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files } });

      await waitFor(() => {
        expect(mockOnError).toHaveBeenCalledWith('Maximum 10 images allowed');
      });
    });
  });

  describe('Upload Flow', () => {
    it('should upload to server when itemId exists', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          images: [{ id: 'img1', url: '/uploads/items/item1/test.jpg', order: 0 }],
        }),
      });

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/item1/images',
          expect.objectContaining({
            method: 'POST',
            body: expect.any(FormData),
          })
        );
      });

      expect(mockOnUploadSuccess).toHaveBeenCalled();
    });

    it('should store locally when no itemId (new item)', async () => {
      const { container } = render(
        <ImageUploader
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      // Mock FileReader
      const mockFileReader = {
        readAsDataURL: jest.fn(),
        onload: null as ((ev: ProgressEvent<FileReader>) => void) | null,
        result: 'data:image/jpeg;base64,fakedata',
      };
      global.FileReader = jest.fn(() => mockFileReader) as unknown as typeof FileReader;

      fireEvent.change(input, { target: { files: [jpegFile] } });

      // Trigger FileReader onload
      await waitFor(() => {
        if (mockFileReader.onload) {
          mockFileReader.onload({ target: mockFileReader } as unknown as ProgressEvent<FileReader>);
        }
      });

      expect(mockOnUploadSuccess).toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should show uploading state', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: async () => ({ success: true, images: [] }),
                }),
              100
            )
          )
      );

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(screen.getByText('Uploading...')).toBeInTheDocument();
      });
    });

    it('should handle upload errors', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Upload failed' }),
      });

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(mockOnError).toHaveBeenCalledWith('Upload failed');
      });
    });

    it('should handle multiple file uploads', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const files = [
        new File(['img1'], 'test1.jpg', { type: 'image/jpeg' }),
        new File(['img2'], 'test2.png', { type: 'image/png' }),
        new File(['img3'], 'test3.webp', { type: 'image/webp' }),
      ];

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          images: [
            { id: 'img1', url: '/test1.jpg', order: 0 },
            { id: 'img2', url: '/test2.png', order: 1 },
            { id: 'img3', url: '/test3.webp', order: 2 },
          ],
        }),
      });

      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.change(input, { target: { files } });

      await waitFor(() => {
        expect(mockOnUploadSuccess).toHaveBeenCalled();
      });
    });
  });

  describe('Image Deletion', () => {
    it('should delete image from server', async () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          itemId="item1"
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const deleteButton = screen.getByRole('button', { name: 'Delete image 1' });
      fireEvent.click(deleteButton);

      const confirmButton = screen.getByRole('button', { name: 'Delete Image' });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/item1/images/img1',
          expect.objectContaining({ method: 'DELETE' })
        );
      });

      expect(mockOnUploadSuccess).toHaveBeenCalled();
    });

    it('should handle delete confirmation cancel', async () => {
      const images = [{ id: 'img1', url: '/test1.jpg', order: 0 }];

      render(
        <ImageUploader
          itemId="item1"
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const deleteButton = screen.getByRole('button', { name: 'Delete image 1' });
      fireEvent.click(deleteButton);

      const cancelButton = screen.getByRole('button', { name: 'Cancel' });
      fireEvent.click(cancelButton);

      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should delete temp image without server call', async () => {
      const images = [{ id: 'temp-123', url: 'data:image/jpeg;base64,...', order: 0 }];

      render(
        <ImageUploader
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const deleteButton = screen.getByRole('button', { name: 'Delete image 1' });
      fireEvent.click(deleteButton);

      const confirmButton = screen.getByRole('button', { name: 'Delete Image' });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockOnUploadSuccess).toHaveBeenCalled();
      });

      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('Image Reordering', () => {
    it('should allow drag and drop reordering', async () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          itemId="item1"
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const imageElements = screen.getAllByAltText(/Upload \d+/);
      const firstImage = imageElements[0].closest('[draggable]');
      const secondImage = imageElements[1].closest('[draggable]');

      if (firstImage && secondImage) {
        fireEvent.dragStart(firstImage);
        fireEvent.dragOver(secondImage);
        fireEvent.dragEnd(firstImage);
      }

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/item1/images',
          expect.objectContaining({
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
          })
        );
      });
    });

    it('should show reorder hint when multiple images', () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      expect(
        screen.getByText(/Drag images to reorder. First image will be used as primary./i)
      ).toBeInTheDocument();
    });

    it('should allow accessible button reordering without drag-and-drop', async () => {
      const images = [
        { id: 'img1', url: '/test1.jpg', order: 0 },
        { id: 'img2', url: '/test2.jpg', order: 1 },
      ];

      render(
        <ImageUploader
          itemId="item1"
          currentImages={images}
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const moveLeftBtn = screen.getByRole('button', { name: 'Move image 2 left' });
      fireEvent.click(moveLeftBtn);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/item1/images',
          expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({
              imageOrder: [
                { imageId: 'img2', order: 0 },
                { imageId: 'img1', order: 1 },
              ],
            }),
          })
        );
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty file list', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.change(input, { target: { files: [] } });

      expect(global.fetch).not.toHaveBeenCalled();
      expect(mockOnError).not.toHaveBeenCalled();
    });

    it('should handle network errors gracefully', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(mockOnError).toHaveBeenCalledWith('Upload failed');
      });
    });

    it('should disable upload during ongoing upload', async () => {
      const { container } = render(
        <ImageUploader
          itemId="item1"
          onUploadSuccess={mockOnUploadSuccess}
          onError={mockOnError}
        />
      );

      (global.fetch as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: async () => ({ success: true, images: [] }),
                }),
              100
            )
          )
      );

      const jpegFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(input, { target: { files: [jpegFile] } });

      await waitFor(() => {
        expect(input.disabled).toBe(true);
      });
    });
  });
});
