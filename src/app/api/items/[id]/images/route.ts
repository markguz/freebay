import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { writeFile, mkdir } from 'fs/promises';
import { resolve, sep } from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { withRBAC } from '@/lib/rbac/middleware';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_IMAGES = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const UPLOADS_ROOT = resolve(process.cwd(), 'public', 'uploads', 'items');

type Props = {
  params: Promise<{ id: string }>;
};

interface DetectedImageType {
  mime: (typeof ALLOWED_TYPES)[number];
  ext: '.jpg' | '.png' | '.webp' | '.gif';
}

/**
 * Inspect binary magic bytes to verify the file is genuinely a supported raster image.
 * Blocks disguised HTML, SVG, JS, PHP, or polyglot uploads regardless of Content-Type or filename.
 */
function detectImageType(buffer: Buffer): DetectedImageType | null {
  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }

  // GIF87a or GIF89a: 47 49 46 38 (37|39) 61
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: '.gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }

  return null;
}

const reorderImagesSchema = z.object({
  imageOrder: z
    .array(
      z.object({
        imageId: z.string().min(1),
        order: z.number().int().min(0).max(MAX_IMAGES - 1),
      })
    )
    .min(1)
    .max(MAX_IMAGES),
});

// GET: Fetch all images for an item
export async function GET(req: NextRequest, { params }: Props) {
  const { id } = await params;
  try {
    const images = await prisma.itemImage.findMany({
      where: { itemId: id },
      orderBy: { order: 'asc' },
      select: {
        id: true,
        url: true,
        order: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ images });
  } catch (error) {
    console.error('Fetch images error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch images' },
      { status: 500 }
    );
  }
}

// POST: Upload multiple images (RBAC + ownership + magic-byte validation + UUID filenames)
async function uploadImagesHandler(
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const id = (await context?.params)?.id;
  if (!id || !SAFE_ID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid item ID' }, { status: 400 });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Verify ownership (admins may also manage listings)
    const item = await prisma.item.findUnique({
      where: { id },
      select: { ownerId: true, imageUrl: true },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    if (item.ownerId !== session.user.id && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Check existing images and compute safe next order index
    const existingImages = await prisma.itemImage.findMany({
      where: { itemId: id },
      select: { order: true },
      orderBy: { order: 'desc' },
    });
    const existingCount = existingImages.length;

    const formData = await req.formData();
    const rawEntries = formData.getAll('images');
    const files = rawEntries.filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 });
    }

    if (existingCount + files.length > MAX_IMAGES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_IMAGES} images allowed per item` },
        { status: 400 }
      );
    }

    // Validate ALL files (type, size, and binary magic bytes) BEFORE writing anything to disk or DB
    const validatedFiles: Array<{ buffer: Buffer; detected: DetectedImageType }> = [];

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type as (typeof ALLOWED_TYPES)[number])) {
        return NextResponse.json(
          { error: 'Invalid file type. Allowed: JPEG, PNG, WebP, GIF' },
          { status: 400 }
        );
      }

      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: 'File must be non-empty and no larger than 5MB' },
          { status: 400 }
        );
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      if (buffer.length === 0 || buffer.length > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: 'File must be non-empty and no larger than 5MB' },
          { status: 400 }
        );
      }

      const detected = detectImageType(buffer);
      if (!detected || detected.mime !== file.type) {
        return NextResponse.json(
          { error: 'File content does not match an allowed image format (JPEG, PNG, WebP, GIF)' },
          { status: 400 }
        );
      }

      validatedFiles.push({ buffer, detected });
    }

    // Enforce directory containment strictly within public/uploads/items/
    const uploadDir = resolve(UPLOADS_ROOT, id);
    if (!uploadDir.startsWith(`${UPLOADS_ROOT}${sep}`)) {
      return NextResponse.json({ error: 'Invalid upload path' }, { status: 400 });
    }

    await mkdir(uploadDir, { recursive: true });

    const uploadedImages = [];
    let orderIndex = existingImages.length > 0 ? existingImages[0].order + 1 : 0;

    for (const { buffer, detected } of validatedFiles) {
      // Server-generated UUID filename with magic-byte-derived extension (never trust file.name)
      const filename = `${orderIndex}-${Date.now()}-${crypto.randomUUID()}${detected.ext}`;
      const filepath = resolve(uploadDir, filename);

      if (!filepath.startsWith(`${uploadDir}${sep}`)) {
        throw new Error('Path traversal attempt blocked');
      }

      await writeFile(filepath, buffer);

      const publicUrl = `/uploads/items/${id}/${filename}`;

      const itemImage = await prisma.itemImage.create({
        data: {
          itemId: id,
          url: publicUrl,
          order: orderIndex,
        },
      });

      uploadedImages.push({
        id: itemImage.id,
        url: itemImage.url,
        order: itemImage.order,
      });

      orderIndex++;
    }

    // Set first image as primary imageUrl if not already set
    if (existingCount === 0 && uploadedImages.length > 0) {
      await prisma.item.update({
        where: { id },
        data: { imageUrl: uploadedImages[0].url },
      });
    }

    return NextResponse.json(
      {
        success: true,
        images: uploadedImages,
        count: uploadedImages.length,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: 'Upload failed' },
      { status: 500 }
    );
  }
}

// PATCH: Reorder images
async function reorderImagesHandler(
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const id = (await context?.params)?.id;
  if (!id || !SAFE_ID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid item ID' }, { status: 400 });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Verify ownership (admins may also manage listings)
    const item = await prisma.item.findUnique({
      where: { id },
      select: { ownerId: true },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    if (item.ownerId !== session.user.id && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const validation = reorderImagesSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid image order format' },
        { status: 400 }
      );
    }

    const { imageOrder } = validation.data;

    // Ensure all submitted orders are unique
    const uniqueOrders = new Set(imageOrder.map((i) => i.order));
    if (uniqueOrders.size !== imageOrder.length) {
      return NextResponse.json(
        { error: 'Duplicate order indices are not allowed' },
        { status: 400 }
      );
    }

    // Verify all imageIds belong to this item before modifying
    const targetIds = imageOrder.map((i) => i.imageId);
    const ownedImages = await prisma.itemImage.findMany({
      where: { itemId: id, id: { in: targetIds } },
      select: { id: true, url: true },
    });

    if (ownedImages.length !== targetIds.length) {
      return NextResponse.json(
        { error: 'One or more images do not belong to this item' },
        { status: 400 }
      );
    }

    // Two-phase transactional update prevents @@unique([itemId, order]) collisions during swaps
    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < imageOrder.length; i++) {
        await tx.itemImage.update({
          where: { id: imageOrder[i].imageId, itemId: id },
          data: { order: 1000 + i },
        });
      }
      for (const { imageId, order } of imageOrder) {
        await tx.itemImage.update({
          where: { id: imageId, itemId: id },
          data: { order },
        });
      }

      // Update primary imageUrl strictly from an image belonging to this item
      const firstImage = imageOrder.find((img) => img.order === 0);
      if (firstImage) {
        const matched = ownedImages.find((img) => img.id === firstImage.imageId);
        if (matched) {
          await tx.item.update({
            where: { id },
            data: { imageUrl: matched.url },
          });
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Reorder error:', error);
    return NextResponse.json(
      { error: 'Failed to reorder images' },
      { status: 500 }
    );
  }
}

export const POST = withRBAC(uploadImagesHandler, {
  requiredPermission: 'EDIT_OWN_LISTING',
});

export const PATCH = withRBAC(reorderImagesHandler, {
  requiredPermission: 'EDIT_OWN_LISTING',
});
