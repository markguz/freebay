#!/usr/bin/env ts-node

/**
 * PostgreSQL Data Import Script
 *
 * Imports data from SQLite JSON export into PostgreSQL database
 * Preserves IDs, timestamps, and maintains referential integrity
 *
 * Usage: npx ts-node scripts/import-postgres-data.ts
 */

import { PrismaClient } from '@prisma/client';
import { readFile } from 'fs/promises';
import { resolve } from 'path';

// ============================================================================
// Type Definitions
// ============================================================================

interface ExportedUser {
  id: string;
  email: string;
  name: string | null;
  password: string;
  createdAt: string;
  updatedAt: string;
}

interface ExportedItem {
  id: string;
  name: string;
  description: string;
  startingPrice: number;
  currentPrice: number;
  imageUrl: string | null;
  startTime: string;
  endTime: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

interface ExportedBid {
  id: string;
  amount: number;
  itemId: string;
  bidderId: string;
  createdAt: string;
}

interface ExportData {
  users: ExportedUser[];
  items: ExportedItem[];
  bids: ExportedBid[];
  exportedAt: string;
  version: string;
}

interface ImportResult {
  success: boolean;
  imported: {
    users: number;
    items: number;
    bids: number;
  };
  skipped?: {
    users: number;
    items: number;
    bids: number;
  };
  errors?: string[];
  warnings?: string[];
  timestamp: string;
  duration?: string;
}

// ============================================================================
// Validation Functions
// ============================================================================

function validateExportData(data: unknown): data is ExportData {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid data format: expected object');
  }

  const record = data as Record<string, unknown>;

  if (!Array.isArray(record.users)) {
    throw new Error('Invalid data format: users must be an array');
  }

  if (!Array.isArray(record.items)) {
    throw new Error('Invalid data format: items must be an array');
  }

  if (!Array.isArray(record.bids)) {
    throw new Error('Invalid data format: bids must be an array');
  }

  return true;
}

function validateUser(user: Record<string, unknown>, index: number): string[] {
  const errors: string[] = [];

  if (!user.id || typeof user.id !== 'string') {
    errors.push(`User ${index}: Invalid or missing id`);
  }
  if (!user.email || typeof user.email !== 'string') {
    errors.push(`User ${index}: Invalid or missing email`);
  }
  if (!user.password || typeof user.password !== 'string') {
    errors.push(`User ${index}: Invalid or missing password`);
  }
  if (!user.createdAt || typeof user.createdAt !== 'string' || isNaN(Date.parse(user.createdAt))) {
    errors.push(`User ${index}: Invalid or missing createdAt timestamp`);
  }
  if (!user.updatedAt || typeof user.updatedAt !== 'string' || isNaN(Date.parse(user.updatedAt))) {
    errors.push(`User ${index}: Invalid or missing updatedAt timestamp`);
  }

  return errors;
}

function validateItem(item: Record<string, unknown>, index: number): string[] {
  const errors: string[] = [];

  if (!item.id || typeof item.id !== 'string') {
    errors.push(`Item ${index}: Invalid or missing id`);
  }
  if (!item.name || typeof item.name !== 'string') {
    errors.push(`Item ${index}: Invalid or missing name`);
  }
  if (!item.description || typeof item.description !== 'string') {
    errors.push(`Item ${index}: Invalid or missing description`);
  }
  if (typeof item.startingPrice !== 'number' || item.startingPrice < 0) {
    errors.push(`Item ${index}: Invalid startingPrice`);
  }
  if (typeof item.currentPrice !== 'number' || item.currentPrice < 0) {
    errors.push(`Item ${index}: Invalid currentPrice`);
  }
  if (!item.ownerId || typeof item.ownerId !== 'string') {
    errors.push(`Item ${index}: Invalid or missing ownerId`);
  }
  if (!item.startTime || typeof item.startTime !== 'string' || isNaN(Date.parse(item.startTime))) {
    errors.push(`Item ${index}: Invalid or missing startTime`);
  }
  if (!item.endTime || typeof item.endTime !== 'string' || isNaN(Date.parse(item.endTime))) {
    errors.push(`Item ${index}: Invalid or missing endTime`);
  }
  if (!item.createdAt || typeof item.createdAt !== 'string' || isNaN(Date.parse(item.createdAt))) {
    errors.push(`Item ${index}: Invalid or missing createdAt timestamp`);
  }
  if (!item.updatedAt || typeof item.updatedAt !== 'string' || isNaN(Date.parse(item.updatedAt))) {
    errors.push(`Item ${index}: Invalid or missing updatedAt timestamp`);
  }

  return errors;
}

function validateBid(bid: Record<string, unknown>, index: number): string[] {
  const errors: string[] = [];

  if (!bid.id || typeof bid.id !== 'string') {
    errors.push(`Bid ${index}: Invalid or missing id`);
  }
  if (typeof bid.amount !== 'number' || bid.amount <= 0) {
    errors.push(`Bid ${index}: Invalid amount (must be positive number)`);
  }
  if (!bid.itemId || typeof bid.itemId !== 'string') {
    errors.push(`Bid ${index}: Invalid or missing itemId`);
  }
  if (!bid.bidderId || typeof bid.bidderId !== 'string') {
    errors.push(`Bid ${index}: Invalid or missing bidderId`);
  }
  if (!bid.createdAt || typeof bid.createdAt !== 'string' || isNaN(Date.parse(bid.createdAt))) {
    errors.push(`Bid ${index}: Invalid or missing createdAt timestamp`);
  }

  return errors;
}

function validateRelationships(data: ExportData): string[] {
  const errors: string[] = [];
  const userIds = new Set(data.users.map(u => u.id));
  const itemIds = new Set(data.items.map(i => i.id));

  // Validate item owner references
  data.items.forEach((item, index) => {
    if (!userIds.has(item.ownerId)) {
      errors.push(`Item ${index} (${item.id}): References non-existent user ${item.ownerId}`);
    }
  });

  // Validate bid references
  data.bids.forEach((bid, index) => {
    if (!itemIds.has(bid.itemId)) {
      errors.push(`Bid ${index} (${bid.id}): References non-existent item ${bid.itemId}`);
    }
    if (!userIds.has(bid.bidderId)) {
      errors.push(`Bid ${index} (${bid.id}): References non-existent user ${bid.bidderId}`);
    }
  });

  return errors;
}

// ============================================================================
// Import Functions
// ============================================================================

async function checkForDuplicates(
  prisma: PrismaClient,
  data: ExportData
): Promise<{ users: Set<string>; items: Set<string>; bids: Set<string> }> {
  console.log('Checking for existing data...');

  const existingUserIds = new Set<string>();
  const existingItemIds = new Set<string>();
  const existingBidIds = new Set<string>();

  // Check users
  for (const user of data.users) {
    const existing = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true },
    });
    if (existing) {
      existingUserIds.add(user.id);
    }
  }

  // Check items
  for (const item of data.items) {
    const existing = await prisma.item.findUnique({
      where: { id: item.id },
      select: { id: true },
    });
    if (existing) {
      existingItemIds.add(item.id);
    }
  }

  // Check bids
  for (const bid of data.bids) {
    const existing = await prisma.bid.findUnique({
      where: { id: bid.id },
      select: { id: true },
    });
    if (existing) {
      existingBidIds.add(bid.id);
    }
  }

  return {
    users: existingUserIds,
    items: existingItemIds,
    bids: existingBidIds,
  };
}

async function importData(
  prisma: PrismaClient,
  data: ExportData,
  skipDuplicates: boolean = false
): Promise<ImportResult> {
  const startTime = Date.now();
  const errors: string[] = [];
  const warnings: string[] = [];

  let importedUsers = 0;
  let importedItems = 0;
  let importedBids = 0;
  let skippedUsers = 0;
  let skippedItems = 0;
  let skippedBids = 0;

  console.log('\n=== Starting PostgreSQL Import ===\n');
  console.log(`Users to import: ${data.users.length}`);
  console.log(`Items to import: ${data.items.length}`);
  console.log(`Bids to import: ${data.bids.length}`);
  console.log();

  // Check for duplicates
  const duplicates = await checkForDuplicates(prisma, data);

  if (duplicates.users.size > 0 || duplicates.items.size > 0 || duplicates.bids.size > 0) {
    const duplicateCount = duplicates.users.size + duplicates.items.size + duplicates.bids.size;
    const message = `Found ${duplicateCount} existing records (Users: ${duplicates.users.size}, Items: ${duplicates.items.size}, Bids: ${duplicates.bids.size})`;

    if (skipDuplicates) {
      warnings.push(message);
      console.log(`⚠️  ${message} - Will skip duplicates`);
    } else {
      errors.push(message);
      console.error(`❌ ${message} - Import aborted`);
      return {
        success: false,
        imported: { users: 0, items: 0, bids: 0 },
        errors,
        warnings,
        timestamp: new Date().toISOString(),
      };
    }
  }

  try {
    // Execute import in a transaction for atomicity
    await prisma.$transaction(async (tx) => {
      // Import Users
      console.log('Importing users...');

      // Get default BUYER role
      const buyerRole = await tx.role.findUnique({
        where: { name: 'BUYER' }
      });

      if (!buyerRole) {
        throw new Error('BUYER role not found. Please run seed script first.');
      }

      for (const user of data.users) {
        if (duplicates.users.has(user.id)) {
          skippedUsers++;
          continue;
        }

        try {
          await tx.user.create({
            data: {
              id: user.id,
              email: user.email,
              name: user.name,
              password: user.password,
              roleId: buyerRole.id, // Assign default BUYER role
              createdAt: new Date(user.createdAt),
              updatedAt: new Date(user.updatedAt),
            },
          });
          importedUsers++;
        } catch (error) {
          const errorMsg = `Failed to import user ${user.email}: ${error instanceof Error ? error.message : String(error)}`;
          errors.push(errorMsg);
          throw new Error(errorMsg);
        }
      }
      console.log(`✓ Imported ${importedUsers} users${skippedUsers > 0 ? ` (skipped ${skippedUsers})` : ''}`);

      // Import Items
      console.log('Importing items...');
      for (const item of data.items) {
        if (duplicates.items.has(item.id)) {
          skippedItems++;
          continue;
        }

        try {
          await tx.item.create({
            data: {
              id: item.id,
              name: item.name,
              description: item.description,
              startingPrice: item.startingPrice,
              currentPrice: item.currentPrice,
              imageUrl: item.imageUrl,
              startTime: new Date(item.startTime),
              endTime: new Date(item.endTime),
              ownerId: item.ownerId,
              createdAt: new Date(item.createdAt),
              updatedAt: new Date(item.updatedAt),
            },
          });
          importedItems++;
        } catch (error) {
          const errorMsg = `Failed to import item ${item.name}: ${error instanceof Error ? error.message : String(error)}`;
          errors.push(errorMsg);
          throw new Error(errorMsg);
        }
      }
      console.log(`✓ Imported ${importedItems} items${skippedItems > 0 ? ` (skipped ${skippedItems})` : ''}`);

      // Import Bids
      console.log('Importing bids...');
      for (const bid of data.bids) {
        if (duplicates.bids.has(bid.id)) {
          skippedBids++;
          continue;
        }

        try {
          await tx.bid.create({
            data: {
              id: bid.id,
              amount: bid.amount,
              itemId: bid.itemId,
              bidderId: bid.bidderId,
              createdAt: new Date(bid.createdAt),
            },
          });
          importedBids++;
        } catch (error) {
          const errorMsg = `Failed to import bid ${bid.id}: ${error instanceof Error ? error.message : String(error)}`;
          errors.push(errorMsg);
          throw new Error(errorMsg);
        }
      }
      console.log(`✓ Imported ${importedBids} bids${skippedBids > 0 ? ` (skipped ${skippedBids})` : ''}`);

      // Verify counts
      const [userCount, itemCount, bidCount] = await Promise.all([
        tx.user.count(),
        tx.item.count(),
        tx.bid.count(),
      ]);

      console.log('\n=== Verification ===');
      console.log(`Total users in database: ${userCount}`);
      console.log(`Total items in database: ${itemCount}`);
      console.log(`Total bids in database: ${bidCount}`);
    }, {
      timeout: 60000, // 60 second timeout
    });

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    return {
      success: true,
      imported: {
        users: importedUsers,
        items: importedItems,
        bids: importedBids,
      },
      skipped: skippedUsers > 0 || skippedItems > 0 || skippedBids > 0 ? {
        users: skippedUsers,
        items: skippedItems,
        bids: skippedBids,
      } : undefined,
      errors: errors.length > 0 ? errors : undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
      timestamp: new Date().toISOString(),
      duration: `${duration}s`,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('\n❌ Import failed:', errorMsg);
    console.error('Transaction rolled back - no data was imported');

    return {
      success: false,
      imported: {
        users: importedUsers,
        items: importedItems,
        bids: importedBids,
      },
      errors: [...errors, errorMsg],
      warnings,
      timestamp: new Date().toISOString(),
    };
  }
}

// ============================================================================
// Main Function
// ============================================================================

async function main() {
  const prisma = new PrismaClient();

  try {
    // Check database connection
    console.log('Checking database connection...');
    await prisma.$connect();
    console.log('✓ Connected to PostgreSQL database\n');

    // Read and parse JSON file
    const dataPath = resolve(process.cwd(), 'data', 'sqlite-export.json');
    console.log(`Reading data from: ${dataPath}`);

    let rawData: string;
    try {
      rawData = await readFile(dataPath, 'utf-8');
    } catch (error) {
      console.error(`\n❌ Failed to read file: ${dataPath}`);
      console.error('Make sure the export file exists at data/sqlite-export.json');
      process.exit(1);
    }

    // Parse JSON
    let data: unknown;
    try {
      data = JSON.parse(rawData);
      console.log('✓ JSON parsed successfully\n');
    } catch (error) {
      console.error('\n❌ Invalid JSON format');
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }

    // Validate data structure
    console.log('=== Validating Data ===\n');
    if (!validateExportData(data)) {
      process.exit(1);
    }
    console.log('✓ Data structure is valid');

    // Validate individual records
    const validationErrors: string[] = [];

    data.users.forEach((user, index: number) => {
      validationErrors.push(...validateUser(user as unknown as Record<string, unknown>, index));
    });

    data.items.forEach((item, index: number) => {
      validationErrors.push(...validateItem(item as unknown as Record<string, unknown>, index));
    });

    data.bids.forEach((bid, index: number) => {
      validationErrors.push(...validateBid(bid as unknown as Record<string, unknown>, index));
    });

    if (validationErrors.length > 0) {
      console.error('\n❌ Data validation failed:');
      validationErrors.forEach(error => console.error(`  - ${error}`));
      process.exit(1);
    }
    console.log('✓ All records validated successfully');

    // Validate relationships
    const relationshipErrors = validateRelationships(data);
    if (relationshipErrors.length > 0) {
      console.error('\n❌ Relationship validation failed:');
      relationshipErrors.forEach(error => console.error(`  - ${error}`));
      process.exit(1);
    }
    console.log('✓ All relationships are valid');

    // Check for skip duplicates flag
    const skipDuplicates = process.argv.includes('--skip-duplicates');
    if (skipDuplicates) {
      console.log('\n⚠️  Skip duplicates mode enabled');
    }

    // Import data
    const result = await importData(prisma, data, skipDuplicates);

    // Display results
    console.log('\n=== Import Results ===\n');
    console.log(`Status: ${result.success ? '✓ SUCCESS' : '❌ FAILED'}`);
    console.log(`Timestamp: ${result.timestamp}`);
    if (result.duration) {
      console.log(`Duration: ${result.duration}`);
    }
    console.log('\nImported:');
    console.log(`  Users: ${result.imported.users}`);
    console.log(`  Items: ${result.imported.items}`);
    console.log(`  Bids: ${result.imported.bids}`);

    if (result.skipped) {
      console.log('\nSkipped (duplicates):');
      console.log(`  Users: ${result.skipped.users}`);
      console.log(`  Items: ${result.skipped.items}`);
      console.log(`  Bids: ${result.skipped.bids}`);
    }

    if (result.warnings && result.warnings.length > 0) {
      console.log('\nWarnings:');
      result.warnings.forEach(warning => console.log(`  ⚠️  ${warning}`));
    }

    if (result.errors && result.errors.length > 0) {
      console.log('\nErrors:');
      result.errors.forEach(error => console.log(`  ❌ ${error}`));
    }

    // Exit with appropriate code
    process.exit(result.success ? 0 : 1);

  } catch (error) {
    console.error('\n❌ Unexpected error:');
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// ============================================================================
// Execute
// ============================================================================

main();
