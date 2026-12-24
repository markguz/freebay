'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, Trash2, Upload } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export interface UploadedImage {
  id: string;
  url: string;
  order: number;
  file?: File;
}

interface ImageUploaderProps {
  itemId?: string;
  currentImages?: UploadedImage[];
  onUploadSuccess: (images: UploadedImage[]) => void;
  onError: (error: string) => void;
  maxImages?: number;
}

export function ImageUploader({
  itemId,
  currentImages = [],
  onUploadSuccess,
  onError,
  maxImages = 10,
}: ImageUploaderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [images, setImages] = useState<UploadedImage[]>(currentImages);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const readFileAsDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const uploadImagesToServer = async (files: File[]) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      files.forEach((file) => {
        formData.append('images', file);
      });

      const response = await fetch(`/api/items/${itemId}/images`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        const updatedImages = [...images, ...data.images];
        setImages(updatedImages);
        onUploadSuccess(updatedImages);
      } else {
        const errorData = await response.json();
        onError(errorData.error || 'Upload failed');
      }
    } catch {
      onError('Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const processFiles = async (files: File[]) => {
    if (files.length === 0) return;

    if (images.length + files.length > maxImages) {
      onError(`Maximum ${maxImages} images allowed`);
      return;
    }

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        onError(`${file.name} is not a valid image file`);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        onError(`${file.name} must be less than 5MB`);
        return;
      }
    }

    if (itemId) {
      await uploadImagesToServer(files);
    } else {
      const newImages: UploadedImage[] = await Promise.all(
        files.map(async (file, index) => {
          const preview = await readFileAsDataURL(file);
          return {
            id: `temp-${Date.now()}-${index}`,
            url: preview,
            order: images.length + index,
            file,
          };
        })
      );
      const updatedImages = [...images, ...newImages];
      setImages(updatedImages);
      onUploadSuccess(updatedImages);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await processFiles(files);
  };

  const handleDropzoneDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragActive(false);
    if (isUploading) return;
    const files = Array.from(e.dataTransfer.files || []);
    await processFiles(files);
  };

  const persistOrder = async (reorderedImages: UploadedImage[]) => {
    setImages(reorderedImages);
    if (itemId) {
      try {
        const imageOrder = reorderedImages.map((img) => ({
          imageId: img.id,
          order: img.order,
        }));

        const res = await fetch(`/api/items/${itemId}/images`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageOrder }),
        });

        if (!res.ok) {
          onError('Failed to reorder images');
          return;
        }
        onUploadSuccess(reorderedImages);
      } catch {
        onError('Failed to reorder images');
      }
    } else {
      onUploadSuccess(reorderedImages);
    }
  };

  const handleMoveImage = async (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= images.length || fromIndex === toIndex) return;
    const next = [...images];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    const reordered = next.map((img, idx) => ({ ...img, order: idx }));
    await persistOrder(reordered);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    setIsDeleting(true);

    try {
      if (itemId && !pendingDeleteId.startsWith('temp-')) {
        const response = await fetch(`/api/items/${itemId}/images/${pendingDeleteId}`, {
          method: 'DELETE',
        });

        if (!response.ok) {
          const errorData = await response.json();
          onError(errorData.error || 'Delete failed');
          return;
        }
      }

      const updatedImages = images
        .filter((img) => img.id !== pendingDeleteId)
        .map((img, index) => ({ ...img, order: index }));
      setImages(updatedImages);
      onUploadSuccess(updatedImages);
    } catch {
      onError('Delete failed');
    } finally {
      setIsDeleting(false);
      setPendingDeleteId(null);
    }
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newImages = [...images];
    const draggedImage = newImages[draggedIndex];
    newImages.splice(draggedIndex, 1);
    newImages.splice(index, 0, draggedImage);

    const reorderedImages = newImages.map((img, idx) => ({ ...img, order: idx }));
    setImages(reorderedImages);
    setDraggedIndex(index);
  };

  const handleDragEnd = async () => {
    if (draggedIndex !== null) {
      await persistOrder(images);
    }
    setDraggedIndex(null);
  };

  return (
    <div className="space-y-4">
      {/* Upload dropzone */}
      {images.length < maxImages && (
        <div className="flex items-center justify-center w-full">
          <label
            htmlFor="image-upload"
            onDragOver={(e) => {
              e.preventDefault();
              if (!isUploading) setIsDragActive(true);
            }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={handleDropzoneDrop}
            className={`flex flex-col items-center justify-center w-full min-h-36 px-4 py-6 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
              isDragActive
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/15'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:bg-blue-50/50 dark:hover:bg-blue-500/10 hover:border-blue-400 dark:hover:border-blue-500'
            } ${isUploading ? 'opacity-60 cursor-wait' : ''}`}
          >
            <div className="flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2.5">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 font-semibold">
                {isUploading ? 'Uploading...' : 'Click to upload or drag and drop'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                PNG, JPG, GIF or WebP (max 5MB each)
              </p>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1.5 tabular-nums">
                {images.length}/{maxImages} images uploaded
              </p>
            </div>
            <input
              id="image-upload"
              type="file"
              className="sr-only"
              accept="image/*"
              multiple
              onChange={handleFileSelect}
              disabled={isUploading}
              ref={fileInputRef}
            />
          </label>
        </div>
      )}

      {/* Image gallery */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {images.map((image, index) => (
            <div
              key={image.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={`group rounded-xl overflow-hidden border-2 bg-white dark:bg-slate-900 shadow-xs transition-opacity ${
                index === 0
                  ? 'border-blue-600 dark:border-blue-500'
                  : 'border-slate-200 dark:border-slate-800'
              } ${draggedIndex === index ? 'opacity-50' : ''}`}
            >
              <div className="relative aspect-square bg-slate-100 dark:bg-slate-800 cursor-move">
                {index === 0 && (
                  <span className="absolute top-2 left-2 bg-blue-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md z-10 shadow-xs">
                    Primary
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 bg-slate-900/70 text-white p-1 rounded-md z-10"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.url}
                  alt={`Upload ${index + 1}`}
                  className="w-full h-full object-cover"
                />

                <span className="absolute bottom-2 left-2 bg-slate-900/75 text-white text-xs font-semibold px-2 py-0.5 rounded-md tabular-nums">
                  {index + 1}
                </span>
              </div>

              <div className="p-1.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMoveImage(index, index - 1)}
                        disabled={index === 0}
                        aria-label={`Move image ${index + 1} left`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveImage(index, index + 1)}
                        disabled={index === images.length - 1}
                        aria-label={`Move image ${index + 1} right`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(image.id)}
                  aria-label={`Delete image ${index + 1}`}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {images.length > 1 && (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
          Drag images to reorder. First image will be used as primary. You can also use the arrow buttons.
        </p>
      )}

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="Delete image?"
        description="Are you sure you want to remove this image from the listing?"
        confirmLabel="Delete Image"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
