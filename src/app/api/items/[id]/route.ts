import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { z } from 'zod';
import { withRBAC, PERMISSIONS, ROLES } from '@/lib/rbac';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

// Safe public user projection — never expose password hashes, emails, or internal fields
const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  image: true,
} as const;

const safeHttpUrlSchema = z
  .string()
  .url('Invalid URL')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Image URL must use http or https protocol');

// Validation schema for updating items
const updateItemSchema = z
  .object({
    name: z
      .string()
      .min(1, 'Name is required')
      .max(100, 'Name must not exceed 100 characters')
      .optional(),
    description: z
      .string()
      .max(1000, 'Description must not exceed 1000 characters')
      .optional(),
    imageUrl: safeHttpUrlSchema.optional(),
    startingPrice: z
      .number()
      .nonnegative('Starting price must be 0 or greater')
      .optional(),
    buyItNowPrice: z
      .number()
      .nonnegative('Buy-it-now price must be 0 or greater')
      .nullable()
      .optional(),
    endTime: z
      .string()
      .datetime('End time must be a valid ISO date string')
      .optional(),
    listingType: z.enum(['AUCTION', 'BUY_IT_NOW', 'BOTH']).optional(),
  })
  .refine(
    (data) => {
      if (data.endTime && new Date(data.endTime) <= new Date()) {
        return false;
      }
      return true;
    },
    {
      message: 'End time must be in the future',
      path: ['endTime'],
    }
  );

export async function GET(req: NextRequest, { params }: Props) {
  const { id } = await params;
  try {
    const item = await prisma.item.findUnique({
      where: { id },
      include: {
        owner: {
          select: PUBLIC_USER_SELECT,
        },
        buyer: {
          select: PUBLIC_USER_SELECT,
        },
        bids: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            bidder: {
              select: PUBLIC_USER_SELECT,
            },
          },
        },
        images: {
          select: {
            id: true,
            url: true,
            order: true,
          },
          orderBy: {
            order: 'asc',
          },
        },
      },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error('Item fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch item' }, { status: 500 });
  }
}

// Protected handler for updating items
const updateItemHandler = async (
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
) => {
  const id = (await context?.params)?.id;
  if (!id) {
    return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
  }
  try {
    const session = await auth();

    if (!session?.user?.id) {
      throw new Error('Session validation failed');
    }

    const body = await req.json();
    const validationResult = updateItemSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.issues },
        { status: 400 }
      );
    }

    // Fetch item status, owner, and bid count (decoupled from startTime)
    const item = await prisma.item.findUnique({
      where: { id },
      select: {
        id: true,
        ownerId: true,
        status: true,
        _count: { select: { bids: true } },
      },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const isOwner = item.ownerId === session.user.id;
    const isAdmin = session.user.role === ROLES.ADMIN;

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        {
          error: 'Access denied',
          message: 'You do not own this listing',
          code: 'FORBIDDEN',
        },
        { status: 403 }
      );
    }

    // Cannot edit non-active listings
    if (item.status !== 'ACTIVE') {
      return NextResponse.json(
        {
          error: `Cannot edit a ${item.status.toLowerCase()} listing`,
        },
        { status: 400 }
      );
    }

    // Once bids have been placed, lock pricing, listingType, and endTime for bid integrity
    const hasBids = item._count.bids > 0;

    if (hasBids) {
      const allowedFields = ['name', 'description', 'imageUrl'];
      const attemptedFields = Object.keys(validationResult.data);
      const disallowedFields = attemptedFields.filter(
        (field) => !allowedFields.includes(field)
      );

      if (disallowedFields.length > 0) {
        return NextResponse.json(
          {
            error: `Cannot edit ${disallowedFields.join(', ')} after bids have been placed. Only name, description, and images can be edited.`,
          },
          { status: 400 }
        );
      }
    }

    // Prepare update payload
    const updateData: Record<string, unknown> = {};

    if (validationResult.data.name !== undefined) {
      updateData.name = validationResult.data.name;
    }
    if (validationResult.data.description !== undefined) {
      updateData.description = validationResult.data.description;
    }
    if (validationResult.data.imageUrl !== undefined) {
      updateData.imageUrl = validationResult.data.imageUrl;
    }

    if (!hasBids) {
      if (validationResult.data.startingPrice !== undefined) {
        updateData.startingPrice = validationResult.data.startingPrice;
        updateData.currentPrice = validationResult.data.startingPrice;
      }
      if (validationResult.data.buyItNowPrice !== undefined) {
        updateData.buyItNowPrice = validationResult.data.buyItNowPrice;
      }
      if (validationResult.data.listingType !== undefined) {
        updateData.listingType = validationResult.data.listingType;
      }
      // Keep free-item invariant consistent with POST /api/items
      if (validationResult.data.startingPrice === 0) {
        updateData.listingType = 'BUY_IT_NOW';
        updateData.buyItNowPrice = 0;
      }
      if (validationResult.data.endTime) {
        updateData.endTime = new Date(validationResult.data.endTime);
      }
    }

    const updatedItem = await prisma.item.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(updatedItem, { status: 200 });
  } catch (error) {
    console.error('Item update error:', error);
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 });
  }
};

export const PUT = withRBAC(updateItemHandler, {
  requiredPermission: PERMISSIONS.EDIT_OWN_LISTING,
});

// Protected handler for cancelling items
const cancelItemHandler = async (
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
) => {
  const id = (await context?.params)?.id;
  if (!id) {
    return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
  }
  try {
    const session = await auth();

    if (!session?.user?.id) {
      throw new Error('Session validation failed');
    }

    const item = await prisma.item.findUnique({
      where: { id },
      select: { id: true, ownerId: true, status: true },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const isOwner = item.ownerId === session.user.id;
    const isAdmin = session.user.role === ROLES.ADMIN;

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        {
          error: 'Access denied',
          message: 'You do not own this listing',
          code: 'FORBIDDEN',
        },
        { status: 403 }
      );
    }

    if (item.status === 'SOLD') {
      return NextResponse.json(
        { error: 'Cannot cancel a sold item' },
        { status: 400 }
      );
    }

    if (item.status === 'CANCELLED') {
      return NextResponse.json(
        { error: 'Item is already cancelled' },
        { status: 400 }
      );
    }

    if (item.status === 'EXPIRED') {
      return NextResponse.json(
        { error: 'Cannot cancel an expired item' },
        { status: 400 }
      );
    }

    const cancelledItem = await prisma.item.update({
      where: { id },
      data: {
        status: 'CANCELLED',
      },
    });

    return NextResponse.json(
      { message: 'Item cancelled successfully', item: cancelledItem },
      { status: 200 }
    );
  } catch (error) {
    console.error('Item cancel error:', error);
    return NextResponse.json({ error: 'Failed to cancel item' }, { status: 500 });
  }
};

export const PATCH = withRBAC(cancelItemHandler, {
  requiredPermission: PERMISSIONS.EDIT_OWN_LISTING,
});

// Protected handler for deleting items
const deleteItemHandler = async (
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
) => {
  const id = (await context?.params)?.id;
  if (!id) {
    return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
  }
  try {
    const session = await auth();

    if (!session?.user?.id || !session?.user?.role) {
      throw new Error('Session validation failed');
    }

    const item = await prisma.item.findUnique({
      where: { id },
      select: {
        id: true,
        ownerId: true,
        status: true,
        _count: { select: { bids: true } },
      },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const isOwner = item.ownerId === session.user.id;
    const isAdmin = session.user.role === ROLES.ADMIN;

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        {
          error: 'Access denied',
          message: 'You do not own this listing',
          code: 'FORBIDDEN',
        },
        { status: 403 }
      );
    }

    // Never allow deleting a sold item (preserves purchase history)
    if (item.status === 'SOLD') {
      return NextResponse.json(
        { error: 'Cannot delete a sold listing' },
        { status: 400 }
      );
    }

    // Sellers cannot delete listings that already have bids (admins may moderate)
    if (!isAdmin && item._count.bids > 0) {
      return NextResponse.json(
        {
          error:
            'Cannot delete a listing that already has bids. Cancel the listing instead.',
        },
        { status: 400 }
      );
    }

    // Delete bids and item atomically
    await prisma.$transaction([
      prisma.bid.deleteMany({ where: { itemId: id } }),
      prisma.item.delete({ where: { id } }),
    ]);

    return NextResponse.json(
      { message: 'Item deleted successfully' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Item delete error:', error);
    return NextResponse.json({ error: 'Failed to delete item' }, { status: 500 });
  }
};

export const DELETE = withRBAC(deleteItemHandler, {
  requiredPermission: PERMISSIONS.DELETE_OWN_LISTING,
});
