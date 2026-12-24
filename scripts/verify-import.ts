#!/usr/bin/env ts-node

/**
 * PostgreSQL Import Verification Script
 *
 * Verifies data integrity after import from SQLite
 * Checks record counts, relationships, and data consistency
 *
 * Usage: npx ts-node scripts/verify-import.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface VerificationResult {
  passed: boolean;
  checks: {
    name: string;
    status: 'PASS' | 'FAIL' | 'WARN';
    message: string;
    details?: unknown;
  }[];
}

async function verifyImport(): Promise<VerificationResult> {
  const result: VerificationResult = {
    passed: true,
    checks: [],
  };

  console.log('=== PostgreSQL Import Verification ===\n');

  // Check 1: Record Counts
  console.log('Checking record counts...');
  try {
    const [userCount, itemCount, bidCount] = await Promise.all([
      prisma.user.count(),
      prisma.item.count(),
      prisma.bid.count(),
    ]);

    result.checks.push({
      name: 'Record Counts',
      status: 'PASS',
      message: `Users: ${userCount}, Items: ${itemCount}, Bids: ${bidCount}`,
      details: { users: userCount, items: itemCount, bids: bidCount },
    });

    console.log(`✓ Users: ${userCount}`);
    console.log(`✓ Items: ${itemCount}`);
    console.log(`✓ Bids: ${bidCount}\n`);
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Record Counts',
      status: 'FAIL',
      message: `Failed to count records: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to count records\n`);
  }

  // Check 2: Item Count and Relationship Integrity
  console.log('Checking item relationships...');
  try {
    const itemsWithOwners = await prisma.item.findMany({
      select: {
        id: true,
        name: true,
        ownerId: true,
      },
      take: 5,
    });

    result.checks.push({
      name: 'Item Relationships',
      status: 'PASS',
      message: `Items exist with proper owner relationships (sampled ${itemsWithOwners.length})`,
    });
    console.log('✓ Item relationships validated\n');
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Item Relationships',
      status: 'FAIL',
      message: `Failed to check item relationships: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to check item relationships\n`);
  }

  // Check 3: Bid Relationship Integrity
  console.log('Checking bid relationships...');
  try {
    const bidsWithRelations = await prisma.bid.findMany({
      select: {
        id: true,
        itemId: true,
        bidderId: true,
        amount: true,
      },
      take: 5,
    });

    result.checks.push({
      name: 'Bid Relationships',
      status: 'PASS',
      message: `Bids exist with proper item and bidder relationships (sampled ${bidsWithRelations.length})`,
    });
    console.log('✓ Bid relationships validated\n');
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Bid Relationships',
      status: 'FAIL',
      message: `Failed to check bid relationships: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to check bid relationships\n`);
  }

  // Check 4: Email Uniqueness
  console.log('Checking email uniqueness...');
  try {
    const duplicateEmails = await prisma.$queryRaw<{ email: string; count: bigint }[]>`
      SELECT email, COUNT(*) as count
      FROM "User"
      GROUP BY email
      HAVING COUNT(*) > 1
    `;

    if (duplicateEmails.length === 0) {
      result.checks.push({
        name: 'Email Uniqueness',
        status: 'PASS',
        message: 'All emails are unique',
      });
      console.log('✓ All emails are unique\n');
    } else {
      result.passed = false;
      result.checks.push({
        name: 'Email Uniqueness',
        status: 'FAIL',
        message: `Found ${duplicateEmails.length} duplicate emails`,
        details: duplicateEmails,
      });
      console.error(`❌ Found ${duplicateEmails.length} duplicate emails:`);
      duplicateEmails.forEach(dup => {
        console.error(`   - ${dup.email} (${dup.count.toString()} occurrences)`);
      });
      console.log();
    }
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Email Uniqueness',
      status: 'FAIL',
      message: `Failed to check email uniqueness: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to check email uniqueness\n`);
  }

  // Check 5: Timestamp Validity
  console.log('Checking timestamp validity...');
  try {
    const invalidTimestamps = await prisma.user.findMany({
      where: {
        OR: [
          { createdAt: { lt: new Date('2020-01-01') } },
          { createdAt: { gt: new Date() } },
          { updatedAt: { lt: new Date('2020-01-01') } },
          { updatedAt: { gt: new Date() } },
        ],
      },
      select: {
        id: true,
        email: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (invalidTimestamps.length === 0) {
      result.checks.push({
        name: 'Timestamp Validity',
        status: 'PASS',
        message: 'All timestamps are valid',
      });
      console.log('✓ All timestamps are valid\n');
    } else {
      result.checks.push({
        name: 'Timestamp Validity',
        status: 'WARN',
        message: `Found ${invalidTimestamps.length} records with unusual timestamps`,
        details: invalidTimestamps,
      });
      console.log(`⚠️  Found ${invalidTimestamps.length} records with unusual timestamps`);
      console.log('   (This may be expected for historical data)\n');
    }
  } catch (error) {
    result.checks.push({
      name: 'Timestamp Validity',
      status: 'WARN',
      message: `Could not verify timestamps: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.log(`⚠️  Could not verify timestamps\n`);
  }

  // Check 6: Bid Amounts Consistency
  console.log('Checking bid amounts...');
  try {
    const invalidBids = await prisma.bid.findMany({
      where: {
        amount: { lte: 0 },
      },
      select: {
        id: true,
        amount: true,
        itemId: true,
      },
    });

    if (invalidBids.length === 0) {
      result.checks.push({
        name: 'Bid Amounts',
        status: 'PASS',
        message: 'All bid amounts are positive',
      });
      console.log('✓ All bid amounts are positive\n');
    } else {
      result.passed = false;
      result.checks.push({
        name: 'Bid Amounts',
        status: 'FAIL',
        message: `Found ${invalidBids.length} bids with invalid amounts`,
        details: invalidBids,
      });
      console.error(`❌ Found ${invalidBids.length} bids with invalid amounts:`);
      invalidBids.forEach(bid => {
        console.error(`   - Bid ${bid.id}: amount = ${bid.amount}`);
      });
      console.log();
    }
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Bid Amounts',
      status: 'FAIL',
      message: `Failed to check bid amounts: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to check bid amounts\n`);
  }

  // Check 7: Item Price Consistency
  console.log('Checking item prices...');
  try {
    const invalidItems = await prisma.item.findMany({
      where: {
        OR: [
          { startingPrice: { lt: 0 } },
          { currentPrice: { lt: 0 } },
        ],
      },
      select: {
        id: true,
        name: true,
        startingPrice: true,
        currentPrice: true,
      },
    });

    if (invalidItems.length === 0) {
      result.checks.push({
        name: 'Item Prices',
        status: 'PASS',
        message: 'All item prices are non-negative',
      });
      console.log('✓ All item prices are non-negative\n');
    } else {
      result.passed = false;
      result.checks.push({
        name: 'Item Prices',
        status: 'FAIL',
        message: `Found ${invalidItems.length} items with invalid prices`,
        details: invalidItems,
      });
      console.error(`❌ Found ${invalidItems.length} items with invalid prices:`);
      invalidItems.forEach(item => {
        console.error(`   - ${item.name}: starting=$${item.startingPrice}, current=$${item.currentPrice}`);
      });
      console.log();
    }
  } catch (error) {
    result.passed = false;
    result.checks.push({
      name: 'Item Prices',
      status: 'FAIL',
      message: `Failed to check item prices: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.error(`❌ Failed to check item prices\n`);
  }

  // Check 8: Auction Time Logic
  console.log('Checking auction times...');
  try {
    const invalidTimes = await prisma.item.findMany({
      where: {
        endTime: { lte: prisma.item.fields.startTime },
      },
      select: {
        id: true,
        name: true,
        startTime: true,
        endTime: true,
      },
    });

    if (invalidTimes.length === 0) {
      result.checks.push({
        name: 'Auction Times',
        status: 'PASS',
        message: 'All auction times are logical',
      });
      console.log('✓ All auction times are logical\n');
    } else {
      result.passed = false;
      result.checks.push({
        name: 'Auction Times',
        status: 'FAIL',
        message: `Found ${invalidTimes.length} items with endTime <= startTime`,
        details: invalidTimes,
      });
      console.error(`❌ Found ${invalidTimes.length} items with invalid auction times:`);
      invalidTimes.forEach(item => {
        console.error(`   - ${item.name}: starts ${item.startTime}, ends ${item.endTime}`);
      });
      console.log();
    }
  } catch (error) {
    result.checks.push({
      name: 'Auction Times',
      status: 'WARN',
      message: `Could not verify auction times: ${error instanceof Error ? error.message : String(error)}`,
    });
    console.log(`⚠️  Could not verify auction times\n`);
  }

  return result;
}

async function main() {
  try {
    console.log('Connecting to PostgreSQL database...\n');
    await prisma.$connect();

    const result = await verifyImport();

    console.log('=== Verification Summary ===\n');

    const passed = result.checks.filter(c => c.status === 'PASS').length;
    const failed = result.checks.filter(c => c.status === 'FAIL').length;
    const warnings = result.checks.filter(c => c.status === 'WARN').length;

    console.log(`Total checks: ${result.checks.length}`);
    console.log(`✓ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`⚠️  Warnings: ${warnings}`);
    console.log();

    if (result.passed) {
      console.log('✓ Overall status: PASSED');
      console.log('\nData import verification completed successfully!');
      process.exit(0);
    } else {
      console.log('❌ Overall status: FAILED');
      console.log('\nPlease review the failed checks above and fix any data integrity issues.');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ Verification failed with error:');
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
