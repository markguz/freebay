import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { withRBAC } from '@/lib/rbac/middleware';

class PurchaseValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'PurchaseValidationError';
  }
}

async function purchaseItemHandler(
  req: NextRequest,
  context?: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const id = (await context?.params)?.id;
  if (!id) {
    return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
  }

  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const buyerId = session.user.id;

  try {
    // Use row-level locking (SELECT ... FOR UPDATE) + conditional atomic update
    // so concurrent purchases cannot race or double-sell the same item.
    const result = await prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM "Item" WHERE id = ${id} FOR UPDATE`;
      }

      const item = await tx.item.findUnique({
        where: { id },
      });

      if (!item) {
        throw new PurchaseValidationError('Item not found', 404);
      }

      if (item.status !== 'ACTIVE') {
        throw new PurchaseValidationError('Item is not available for purchase', 400);
      }

      if (
        item.buyItNowPrice === null ||
        item.buyItNowPrice === undefined ||
        (item.listingType !== 'BUY_IT_NOW' && item.listingType !== 'BOTH')
      ) {
        throw new PurchaseValidationError('Buy-it-now not available for this item', 400);
      }

      if (item.ownerId === buyerId) {
        throw new PurchaseValidationError('Cannot purchase your own item', 400);
      }

      if (item.buyerId) {
        throw new PurchaseValidationError('Item already sold', 409);
      }

      if (item.endTime < new Date()) {
        throw new PurchaseValidationError('Auction has ended', 400);
      }

      // Atomically claim the item only if still ACTIVE and unclaimed
      const updated = await tx.item.updateMany({
        where: {
          id,
          status: 'ACTIVE',
          buyerId: null,
        },
        data: {
          status: 'SOLD',
          buyerId,
        },
      });

      if (updated.count !== 1) {
        throw new PurchaseValidationError('Item already sold', 409);
      }

      // Create purchase record
      const purchase = await tx.purchase.create({
        data: {
          itemId: id,
          buyerId,
          amount: item.buyItNowPrice,
        },
      });

      return purchase;
    });

    return NextResponse.json(
      { success: true, purchase: result },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof PurchaseValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    // Handle concurrent unique constraint violation on Purchase.itemId safely
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'Item already sold' },
        { status: 409 }
      );
    }

    // Never leak internal Prisma or runtime error messages to clients
    console.error('Purchase error:', error);
    return NextResponse.json(
      { error: 'Purchase failed' },
      { status: 500 }
    );
  }
}

export const POST = withRBAC(purchaseItemHandler, {
  requiredPermission: 'PURCHASE_ITEM',
});
