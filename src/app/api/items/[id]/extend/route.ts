import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { z } from 'zod';
import { withRBAC } from '@/lib/rbac/middleware';

// Validation schema for extending auction end time
const extendSchema = z.object({
  newEndTime: z
    .string()
    .datetime('New end time must be a valid ISO date string')
    .refine(
      (dateStr) => new Date(dateStr) > new Date(),
      'New end time must be in the future'
    ),
});

async function extendAuctionHandler(
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const id = (await context?.params)?.id;
  if (!id) {
    return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
  }

  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const item = await prisma.item.findUnique({
      where: { id },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    if (item.ownerId !== session.user.id && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Cannot extend non-active auctions
    if (item.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: 'Can only extend active auctions' },
        { status: 400 }
      );
    }

    const body = await req.json();
    const validationResult = extendSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.issues },
        { status: 400 }
      );
    }

    const { newEndTime } = validationResult.data;
    const newEndDate = new Date(newEndTime);

    // Ensure new end time is after current end time
    if (newEndDate <= item.endTime) {
      return NextResponse.json(
        { error: 'New end time must be after current end time' },
        { status: 400 }
      );
    }

    const updatedItem = await prisma.item.update({
      where: { id },
      data: {
        endTime: newEndDate,
      },
    });

    return NextResponse.json(
      { message: 'Auction extended successfully', item: updatedItem },
      { status: 200 }
    );
  } catch (error) {
    console.error('Auction extend error:', error);
    return NextResponse.json({ error: 'Failed to extend auction' }, { status: 500 });
  }
}

export const POST = withRBAC(extendAuctionHandler, {
  requiredPermission: 'EDIT_OWN_LISTING',
});
