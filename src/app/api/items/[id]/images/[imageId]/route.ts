import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { unlink } from 'fs/promises';
import { resolve, sep } from 'path';
import { withRBAC } from '@/lib/rbac/middleware';

const UPLOADS_ROOT = resolve(process.cwd(), 'public', 'uploads', 'items');
const PUBLIC_ROOT = resolve(process.cwd(), 'public');

// DELETE: Remove a specific image
async function deleteImageHandler(
  req: NextRequest,
  context?: { params: Promise<{ id: string; imageId: string }> }
): Promise<NextResponse> {
  const params = context ? await context.params : undefined;
  const id = params?.id;
  const imageId = params?.imageId;

  if (!id || !imageId) {
    return NextResponse.json(
      { error: 'Item ID and image ID are required' },
      { status: 400 }
    );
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

    // Get image to delete (scoped to this item)
    const image = await prisma.itemImage.findUnique({
      where: { id: imageId, itemId: id },
    });

    if (!image) {
      return NextResponse.json({ error: 'Image not found' }, { status: 404 });
    }

    // Delete file from filesystem with strict path containment verification
    try {
      const relativeUrl = image.url.replace(/^\/+/, '');
      const filepath = resolve(PUBLIC_ROOT, relativeUrl);
      if (filepath.startsWith(`${UPLOADS_ROOT}${sep}`)) {
        await unlink(filepath);
      } else {
        console.warn('Skipped file deletion outside uploads directory:', { imageId });
      }
    } catch (fileError) {
      console.error('File deletion error:', fileError);
      // Continue DB cleanup even if file was already removed from disk
    }

    // Delete from database and re-index remaining images atomically
    await prisma.$transaction(async (tx) => {
      await tx.itemImage.delete({
        where: { id: imageId },
      });

      const remainingImages = await tx.itemImage.findMany({
        where: { itemId: id },
        orderBy: { order: 'asc' },
      });

      for (let i = 0; i < remainingImages.length; i++) {
        await tx.itemImage.update({
          where: { id: remainingImages[i].id },
          data: { order: 1000 + i },
        });
      }
      for (let i = 0; i < remainingImages.length; i++) {
        await tx.itemImage.update({
          where: { id: remainingImages[i].id },
          data: { order: i },
        });
      }

      if (item.imageUrl === image.url) {
        const newPrimaryImage = remainingImages[0];
        await tx.item.update({
          where: { id },
          data: { imageUrl: newPrimaryImage?.url || null },
        });
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Image deleted successfully',
    });
  } catch (error) {
    console.error('Delete error:', error);
    return NextResponse.json(
      { error: 'Failed to delete image' },
      { status: 500 }
    );
  }
}

export const DELETE = withRBAC(deleteImageHandler, {
  requiredPermission: 'EDIT_OWN_LISTING',
});
