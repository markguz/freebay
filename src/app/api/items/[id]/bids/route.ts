import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { auth } from '@/auth';
import { z } from 'zod';
import { withRBAC } from '@/lib/rbac/middleware';

// Validation schema for creating bids
const createBidSchema = z.object({
  amount: z
    .number()
    .finite('Bid amount must be a valid finite number')
    .positive('Bid amount must be greater than 0')
    .min(0.01, 'Minimum bid amount is $0.01')
    .max(100000000, 'Bid amount exceeds maximum allowed'),
});

/**
 * Custom error class for business logic validation errors.
 */
class BidValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'BidValidationError';
  }
}

async function createBidHandler(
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

  try {
    const body = await req.json();

    // Validate request body using Zod schema
    const validationResult = createBidSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validationResult.error.issues.map((err) => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        },
        { status: 400 }
      );
    }

    const { amount } = validationResult.data;
    const userId = session.user.id;

    // Acquire a PostgreSQL row-level exclusive lock (SELECT ... FOR UPDATE) inside
    // an interactive transaction AND perform a conditional atomic update so
    // concurrent bids cannot overwrite a higher currentPrice or race against a purchase.
    const bid = await prisma.$transaction(async (tx) => {
      // Acquire row-level lock on the Item row in PostgreSQL
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM "Item" WHERE id = ${id} FOR UPDATE`;
      }

      const item = await tx.item.findUnique({
        where: { id },
      });

      if (!item) {
        throw new BidValidationError('Item not found', 404);
      }

      // Ensure listing is active and not already claimed/sold
      if (item.status !== 'ACTIVE' || item.buyerId) {
        throw new BidValidationError('This item is no longer accepting bids', 400);
      }

      // Ensure listing supports bidding (block BUY_IT_NOW-only listings)
      if (item.listingType === 'BUY_IT_NOW') {
        throw new BidValidationError(
          'This item is Buy It Now only and does not accept bids',
          400
        );
      }

      // Prevent bidding on free items
      if (item.startingPrice === 0) {
        throw new BidValidationError(
          'This is a free item and cannot be bid on. Users can only claim it via Buy It Now.',
          400
        );
      }

      // Check if auction has ended
      if (item.endTime <= new Date()) {
        throw new BidValidationError('Auction has ended', 400);
      }

      // Prevent self-bidding
      if (userId === item.ownerId) {
        throw new BidValidationError('You cannot bid on your own auction', 400);
      }

      // Ensure bid meets minimum starting price
      if (amount < item.startingPrice) {
        throw new BidValidationError(
          `Bid must be at least $${item.startingPrice.toFixed(2)}`,
          400
        );
      }

      // Ensure bid is strictly higher than current price
      if (amount <= item.currentPrice) {
        throw new BidValidationError(
          `Bid must be higher than the current price of $${item.currentPrice}`,
          400
        );
      }

      // Conditional atomic price update guards against any lost-update race
      const updated = await tx.item.updateMany({
        where: {
          id,
          status: 'ACTIVE',
          buyerId: null,
          currentPrice: { lt: amount },
          endTime: { gt: new Date() },
        },
        data: {
          currentPrice: amount,
        },
      });

      if (updated.count !== 1) {
        throw new BidValidationError(
          'Bid could not be placed because the auction state or price changed. Please try again.',
          409
        );
      }

      // Create the bid record atomically with the price update
      const newBid = await tx.bid.create({
        data: {
          amount,
          itemId: id,
          bidderId: userId,
        },
      });

      return newBid;
    });

    return NextResponse.json({ bid }, { status: 201 });
  } catch (error) {
    if (error instanceof BidValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: 'Invalid JSON in request body' },
        { status: 400 }
      );
    }

    console.error('Bid creation error:', error);
    return NextResponse.json(
      { error: 'Bid creation failed' },
      { status: 500 }
    );
  }
}

export const POST = withRBAC(createBidHandler, {
  requiredPermission: 'PLACE_BID',
});
