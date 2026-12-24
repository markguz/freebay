import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { auth } from '@/auth';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { withRBAC } from '@/lib/rbac/middleware';  // ✅ Use NEW RBAC system

// Safe public user projection — never expose password hashes, emails, or internal fields
const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  image: true,
} as const;

// Restrict URLs to http/https to block javascript: and data: URIs
const safeHttpUrlSchema = z
  .string()
  .url('Invalid URL format')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Image URL must use http or https protocol');

// GET endpoint to fetch items with optional filtering
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ownerId = searchParams.get('ownerId');
    const buyerId = searchParams.get('buyerId');

    const where: Prisma.ItemWhereInput = {};

    // Filter by owner or buyer requires authentication and ownership (or ADMIN role)
    if (ownerId || buyerId) {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json(
          { error: 'Unauthorized', code: 'UNAUTHORIZED' },
          { status: 401 }
        );
      }

      const isAdmin = session.user.role === 'ADMIN';

      if (ownerId) {
        if (ownerId !== session.user.id && !isAdmin) {
          return NextResponse.json(
            { error: 'Forbidden', code: 'FORBIDDEN' },
            { status: 403 }
          );
        }
        where.ownerId = ownerId;
        // Owners should see all their items including cancelled ones
      } else if (buyerId) {
        if (buyerId !== session.user.id && !isAdmin) {
          return NextResponse.json(
            { error: 'Forbidden', code: 'FORBIDDEN' },
            { status: 403 }
          );
        }
        // Filter items bought by a user (claimed items)
        where.buyerId = buyerId;
      }
    } else {
      // Non-owners should not see cancelled or sold auctions
      where.status = 'ACTIVE'; // Only show ACTIVE items
      // Exclude SOLD items from public view (where buyerId !== null)
      where.buyerId = null;
    }

    const items = await prisma.item.findMany({
      where,
      include: {
        owner: {
          select: PUBLIC_USER_SELECT,
        },
        buyer: {
          select: PUBLIC_USER_SELECT,
        },
        bids: {
          select: {
            id: true,
            amount: true,
            createdAt: true,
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
          take: 1, // Only get the first image for efficiency
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return NextResponse.json(items);
  } catch (error) {
    console.error('Items fetch error:', {
      message: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    });
    return NextResponse.json(
      { error: 'Failed to fetch items', code: 'FETCH_ERROR' },
      { status: 500 }
    );
  }
}

// Validation schema for creating items
const createItemSchema = z.object({
  name: z
    .string()
    .min(1, 'Name must be at least 1 character')
    .max(100, 'Name must not exceed 100 characters'),
  description: z
    .string()
    .max(1000, 'Description must not exceed 1000 characters')
    .optional()
    .default(''),
  startingPrice: z
    .number()
    .nonnegative('Starting price must be 0 or greater'),
  buyItNowPrice: z.number().nonnegative().optional(),
  listingType: z.enum(['AUCTION', 'BUY_IT_NOW', 'BOTH']).default('AUCTION'),
  endTime: z
    .string()
    .datetime('End time must be a valid ISO date string')
    .refine(
      (dateStr) => new Date(dateStr) > new Date(),
      'End time must be in the future'
    ),
  imageUrl: safeHttpUrlSchema.optional(),
}).refine(
  (data) => {
    // If startingPrice is 0, force to free buy-it-now
    if (data.startingPrice === 0) {
      // Valid - will be converted to BUY_IT_NOW
      return true;
    }

    // If buyItNowPrice is 0, allow it
    if (data.buyItNowPrice === 0) {
      // Valid - free item
      return true;
    }

    // BUY_IT_NOW and BOTH require buyItNowPrice > 0
    if ((data.listingType === 'BUY_IT_NOW' || data.listingType === 'BOTH') &&
        (!data.buyItNowPrice || data.buyItNowPrice <= 0)) {
      // Allow if startingPrice is 0 (will be free)
      if (data.startingPrice === 0) return true;
      return false;
    }

    // BOTH requires buyItNowPrice > startingPrice
    if (data.listingType === 'BOTH' &&
        data.buyItNowPrice &&
        data.buyItNowPrice <= data.startingPrice &&
        data.startingPrice !== 0) {
      return false;
    }
    return true;
  },
  {
    message: 'Invalid pricing configuration',
    path: ['buyItNowPrice'],
  }
);

// Protected handler for creating items - wrapped with RBAC
const createItemHandler = async (req: NextRequest) => {
  try {
    const session = await auth();

    // Session is guaranteed to exist by withRBAC wrapper
    if (!session?.user?.id) {
      throw new Error('Session validation failed');
    }

    const body = await req.json();

    // Validate request body
    const validationResult = createItemSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validationResult.error.issues.map(err => ({
            field: err.path.join('.'),
            message: err.message
          }))
        },
        { status: 400 }
      );
    }

    const { name, description, startingPrice, buyItNowPrice, listingType, endTime, imageUrl } = validationResult.data;
    const userId = session.user.id;

    // CRITICAL FIX 1: Verify user exists in database before creating item
    const userExists = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!userExists) {
      console.warn('User not found in database:', { userId, sessionUser: session.user });
      return NextResponse.json(
        {
          error: 'User account not found. Please log out and log in again.',
          code: 'USER_NOT_FOUND'
        },
        { status: 404 }
      );
    }

    // Auto-convert free items to BUY_IT_NOW
    let finalListingType = listingType;
    let finalBuyItNowPrice = buyItNowPrice;

    if (startingPrice === 0) {
      // Free item - automatically make it BUY_IT_NOW
      finalListingType = 'BUY_IT_NOW';
      finalBuyItNowPrice = 0;
    }

    // CRITICAL FIX 2: Clean and validate imageUrl (restrict to http/https)
    const cleanImageUrl = imageUrl?.trim() || undefined;
    if (cleanImageUrl && !safeHttpUrlSchema.safeParse(cleanImageUrl).success) {
      return NextResponse.json(
        { error: 'Invalid image URL format', code: 'INVALID_URL' },
        { status: 400 }
      );
    }

    const item = await prisma.item.create({
      data: {
        name,
        description,
        startingPrice,
        currentPrice: startingPrice,
        buyItNowPrice: finalBuyItNowPrice,
        listingType: finalListingType,
        endTime: new Date(endTime),
        ownerId: userId,
        startTime: new Date(),
        ...(cleanImageUrl && { imageUrl: cleanImageUrl }),
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    // CRITICAL FIX 3: Enhanced error logging with Prisma error type discrimination
    const errorDetails: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
    };

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // Handle known Prisma errors with specific codes
      errorDetails.code = error.code;
      errorDetails.prismaError = true;

      switch (error.code) {
        case 'P2002':
          // Unique constraint violation
          console.error('Unique constraint violation:', {
            ...errorDetails,
            field: (error.meta as Record<string, unknown> | undefined)?.target,
          });
          return NextResponse.json(
            { error: 'Item with this data already exists', code: 'DUPLICATE_ITEM' },
            { status: 409 }
          );

        case 'P2003':
          // Foreign key constraint violation
          console.error('Foreign key constraint violation:', {
            ...errorDetails,
            field: (error.meta as Record<string, unknown> | undefined)?.field_name,
          });
          return NextResponse.json(
            { error: 'Referenced record not found', code: 'FK_VIOLATION' },
            { status: 400 }
          );

        case 'P1001':
        case 'P1002':
          // Database connection errors
          console.error('Database connection error:', errorDetails);
          return NextResponse.json(
            { error: 'Database connection failed. Please try again.', code: 'DB_CONNECTION_ERROR' },
            { status: 503 }
          );

        case 'P2000':
          // Value too long for column
          console.error('Value too long for column:', {
            ...errorDetails,
            field: (error.meta as Record<string, unknown> | undefined)?.column_name,
          });
          return NextResponse.json(
            { error: 'One or more fields contain values that are too long', code: 'VALUE_TOO_LONG' },
            { status: 400 }
          );

        default:
          console.error('Prisma database error:', {
            ...errorDetails,
            message: error.message,
          });
          return NextResponse.json(
            { error: 'Database operation failed', code: error.code },
            { status: 500 }
          );
      }
    }

    if (error instanceof Prisma.PrismaClientValidationError) {
      // Validation errors
      console.error('Prisma validation error:', {
        ...errorDetails,
        message: error.message,
      });
      return NextResponse.json(
        { error: 'Invalid data format', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    if (error instanceof SyntaxError) {
      // JSON parsing errors
      console.error('JSON parsing error:', {
        ...errorDetails,
        message: error.message,
      });
      return NextResponse.json(
        { error: 'Invalid JSON in request body', code: 'JSON_PARSE_ERROR' },
        { status: 400 }
      );
    }

    // Generic fallback for unexpected errors
    console.error('Item creation error:', {
      ...errorDetails,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    return NextResponse.json(
      { error: 'Item creation failed', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
};

// Export POST handler with RBAC protection
// Only users with CREATE_LISTING permission (SELLER and ADMIN roles) can create listings
export const POST = withRBAC(
  createItemHandler,
  {
    requiredPermission: "CREATE_LISTING",  // ✅ Use database permission name
  }
);