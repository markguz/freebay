import { PrismaClient } from '@prisma/client';

// PrismaClient is attached to the `global` object in development to prevent
// exhausting your database connection limit.
//
// Learn more:
// https://pris.ly/d/help/next-js-best-practices

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Create a new Prisma Client instance only if one doesn't already exist
// In development, Next.js hot reloads can create multiple instances
// Using a global variable ensures we reuse the same instance
const prisma = globalForPrisma.prisma ?? new PrismaClient();

// In development, store the instance on the global object
// This survives hot reloads and prevents multiple instances
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export default prisma;
