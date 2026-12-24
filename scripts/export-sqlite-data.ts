import Database from 'better-sqlite3';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

interface ExportRow {
  id: string;
  [key: string]: unknown;
}

interface ExportData {
  exportedAt: string;
  database: string;
  counts: {
    users: number;
    items: number;
    bids: number;
  };
  data: {
    users: ExportRow[];
    items: ExportRow[];
    bids: ExportRow[];
  };
}

async function exportSQLiteData() {
  console.log('🚀 Starting SQLite data export...\n');

  try {
    const dbPath = './prisma/dev.db';
    const outputPath = './data/sqlite-export.json';

    console.log(`📂 Database: ${dbPath}`);
    console.log(`📝 Output: ${outputPath}\n`);

    // Connect to SQLite database
    const db = new Database(dbPath, { readonly: true });

    console.log('🔍 Fetching data from database...\n');

    // Fetch all users
    const users = db.prepare('SELECT * FROM "User"').all() as ExportRow[];
    console.log(`✓ Users: ${users.length}`);

    // Fetch all items
    const items = db.prepare('SELECT * FROM "Item"').all() as ExportRow[];
    console.log(`✓ Items: ${items.length}`);

    // Fetch all bids
    const bids = db.prepare('SELECT * FROM "Bid"').all() as ExportRow[];
    console.log(`✓ Bids: ${bids.length}`);

    // Close database connection
    db.close();

    // Create export object
    const exportData: ExportData = {
      exportedAt: new Date().toISOString(),
      database: 'sqlite',
      counts: {
        users: users.length,
        items: items.length,
        bids: bids.length,
      },
      data: {
        users,
        items,
        bids,
      },
    };

    // Create directory if it doesn't exist
    mkdirSync(dirname(outputPath), { recursive: true });

    // Write to file
    const json = JSON.stringify(exportData, null, 2);
    writeFileSync(outputPath, json);

    const fileSizeKB = Buffer.byteLength(json) / 1024;

    console.log('\n✅ Export completed successfully!\n');
    console.log('📊 Summary:');
    console.log(`   Total Records: ${users.length + items.length + bids.length}`);
    console.log(`   - Users: ${users.length}`);
    console.log(`   - Items: ${items.length}`);
    console.log(`   - Bids: ${bids.length}\n`);
    console.log(`💾 Export saved to: ${outputPath}`);
    console.log(`📦 File size: ${fileSizeKB.toFixed(2)} KB\n`);

    // Data integrity check
    console.log('🔍 Data Integrity Check:');

    // Check for orphaned items (items without valid owners)
    const orphanedItems = items.filter((item) =>
      !users.find((user) => user.id === item.ownerId)
    );

    if (orphanedItems.length === 0) {
      console.log('   ✓ All items have valid owners');
    } else {
      console.log(`   ⚠️  Found ${orphanedItems.length} orphaned items`);
    }

    // Check for orphaned bids (bids without valid items/bidders)
    const orphanedBids = bids.filter((bid) =>
      !items.find((item) => item.id === bid.itemId) ||
      !users.find((user) => user.id === bid.bidderId)
    );

    if (orphanedBids.length === 0) {
      console.log('   ✓ All bids have valid references');
    } else {
      console.log(`   ⚠️  Found ${orphanedBids.length} orphaned bids`);
    }

    console.log('\n✨ Done!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Export failed:', error);
    console.error('\nTroubleshooting:');
    console.error('- Ensure SQLite database exists at ./prisma/dev.db');
    console.error('- Ensure database is not locked by another process');
    console.error('- Check that you have read permissions on the database file');
    process.exit(1);
  }
}

exportSQLiteData();
