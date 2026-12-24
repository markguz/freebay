# PostgreSQL Data Import Guide

Complete guide for importing SQLite data into PostgreSQL database.

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Running the Import](#running-the-import)
4. [Verification Steps](#verification-steps)
5. [Rollback Instructions](#rollback-instructions)
6. [Troubleshooting](#troubleshooting)
7. [Advanced Usage](#advanced-usage)

---

## Overview

The `import-postgres-data.ts` script imports data from a SQLite JSON export into PostgreSQL while:

- **Preserving all IDs and timestamps** from the source database
- **Maintaining referential integrity** between users, items, and bids
- **Detecting duplicates** before import to prevent conflicts
- **Using transactions** for atomic operations (all-or-nothing)
- **Validating data** comprehensively before any database writes
- **Providing detailed feedback** on success or failure

### Script Features

- **Atomic Import**: Uses Prisma transactions - if any record fails, nothing is imported
- **Duplicate Detection**: Checks for existing records before import
- **Data Validation**: Validates structure, types, and relationships
- **Foreign Key Integrity**: Imports in correct order (Users → Items → Bids)
- **Error Handling**: Comprehensive error messages with rollback on failure
- **Progress Reporting**: Shows detailed progress and results

---

## Prerequisites

### 1. Environment Setup

Ensure your `.env` file contains the PostgreSQL connection string:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public"
```

**Example:**
```env
DATABASE_URL="postgresql://postgres:mypassword@localhost:5432/freebay?schema=public"
```

### 2. Database Migration

Run Prisma migrations to create the PostgreSQL schema:

```bash
npx prisma migrate dev --name init
```

Or generate the Prisma client if migrations already exist:

```bash
npx prisma generate
```

### 3. Export File

Ensure you have the SQLite export file at:
```
data/sqlite-export.json
```

**Required JSON Structure:**
```json
{
  "version": "1.0.0",
  "exportedAt": "2025-10-16T10:30:00.000Z",
  "users": [...],
  "items": [...],
  "bids": [...]
}
```

See `data/sqlite-export-example.json` for a complete example.

---

## Running the Import

### Basic Import (Fail on Duplicates)

```bash
npx ts-node scripts/import-postgres-data.ts
```

This is the **recommended mode** for initial imports. It will:
- Check for any existing records with matching IDs
- Abort immediately if duplicates are found
- Show which records already exist

**Output Example:**
```
Checking database connection...
✓ Connected to PostgreSQL database

Reading data from: /path/to/data/sqlite-export.json
✓ JSON parsed successfully

=== Validating Data ===

✓ Data structure is valid
✓ All records validated successfully
✓ All relationships are valid

Checking for existing data...

=== Starting PostgreSQL Import ===

Users to import: 2
Items to import: 2
Bids to import: 4

Importing users...
✓ Imported 2 users
Importing items...
✓ Imported 2 items
Importing bids...
✓ Imported 4 bids

=== Verification ===
Total users in database: 2
Total items in database: 2
Total bids in database: 4

=== Import Results ===

Status: ✓ SUCCESS
Timestamp: 2025-10-16T12:30:45.123Z
Duration: 1.23s

Imported:
  Users: 2
  Items: 2
  Bids: 4
```

### Import with Duplicate Skipping

If you need to import into a database that already has some records:

```bash
npx ts-node scripts/import-postgres-data.ts --skip-duplicates
```

This will:
- Skip any records with IDs that already exist
- Import only new records
- Show counts of both imported and skipped records

**When to use:**
- Importing additional data to existing database
- Re-running import after partial failure
- Merging data from multiple sources

---

## Verification Steps

### 1. Check Record Counts

After import, verify the counts match your expectations:

```bash
npx prisma studio
```

Or use Prisma Client:

```typescript
// verification-script.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verify() {
  const [userCount, itemCount, bidCount] = await Promise.all([
    prisma.user.count(),
    prisma.item.count(),
    prisma.bid.count(),
  ]);

  console.log('Database counts:');
  console.log(`  Users: ${userCount}`);
  console.log(`  Items: ${itemCount}`);
  console.log(`  Bids: ${bidCount}`);
}

verify();
```

### 2. Verify Data Integrity

Check that relationships are correct:

```sql
-- Check for orphaned items (items with non-existent owners)
SELECT COUNT(*) FROM "Item" i
LEFT JOIN "User" u ON i."ownerId" = u.id
WHERE u.id IS NULL;

-- Should return 0

-- Check for orphaned bids (bids with non-existent items or bidders)
SELECT COUNT(*) FROM "Bid" b
LEFT JOIN "Item" i ON b."itemId" = i.id
LEFT JOIN "User" u ON b."bidderId" = u.id
WHERE i.id IS NULL OR u.id IS NULL;

-- Should return 0
```

### 3. Verify Timestamps

Ensure timestamps were preserved correctly:

```sql
-- Check that createdAt timestamps are in the expected range
SELECT
  MIN("createdAt") as earliest,
  MAX("createdAt") as latest
FROM "User";
```

### 4. Spot Check Data

Manually verify a few records:

```sql
-- Check a specific user
SELECT * FROM "User" WHERE email = 'john.doe@example.com';

-- Check their items
SELECT * FROM "Item" WHERE "ownerId" = '<user-id>';

-- Check bids on an item
SELECT * FROM "Bid" WHERE "itemId" = '<item-id>' ORDER BY amount DESC;
```

---

## Rollback Instructions

### Automatic Rollback

The script uses Prisma transactions, so **if anything fails during import, all changes are automatically rolled back**. No manual cleanup needed.

### Manual Rollback (After Successful Import)

If you need to undo a successful import:

#### Option 1: Delete All Data

```sql
-- WARNING: This deletes ALL data in these tables
TRUNCATE TABLE "Bid", "Item", "User" CASCADE;
```

#### Option 2: Delete Specific Import

If you tracked the imported IDs, you can delete specific records:

```sql
-- Delete specific bids
DELETE FROM "Bid" WHERE id IN ('id1', 'id2', ...);

-- Delete specific items
DELETE FROM "Item" WHERE id IN ('id1', 'id2', ...);

-- Delete specific users
DELETE FROM "User" WHERE id IN ('id1', 'id2', ...);
```

#### Option 3: Restore from Backup

**Best Practice:** Always backup before import:

```bash
# Before import
pg_dump -U postgres -d freebay > backup_before_import.sql

# To restore
psql -U postgres -d freebay < backup_before_import.sql
```

#### Option 4: Reset Database

```bash
# Drop and recreate the database
npx prisma migrate reset

# This will:
# 1. Drop the database
# 2. Create a new database
# 3. Run all migrations
# 4. Run seed script (if configured)
```

---

## Troubleshooting

### Error: "Failed to read file"

**Problem:** Export file not found

**Solution:**
```bash
# Check if file exists
ls -la data/sqlite-export.json

# If not, create it or check the path
mkdir -p data
# Place your export file in the data directory
```

---

### Error: "Invalid JSON format"

**Problem:** Corrupted or malformed JSON

**Solutions:**
1. Validate JSON syntax using an online validator
2. Check for trailing commas
3. Ensure proper UTF-8 encoding
4. Check for special characters in strings

```bash
# Validate JSON using jq
jq . data/sqlite-export.json > /dev/null

# If valid, no output. If invalid, shows error
```

---

### Error: "Data structure validation failed"

**Problem:** Missing required fields or wrong structure

**Solution:**
Check that your JSON has all required fields:

```json
{
  "version": "string",
  "exportedAt": "ISO8601 timestamp",
  "users": [
    {
      "id": "string",
      "email": "string",
      "name": "string | null",
      "password": "string",
      "createdAt": "ISO8601 timestamp",
      "updatedAt": "ISO8601 timestamp"
    }
  ],
  "items": [...],
  "bids": [...]
}
```

---

### Error: "References non-existent user/item"

**Problem:** Foreign key reference points to a record not in the export

**Solutions:**
1. Ensure the export includes all referenced records
2. Check that user IDs in items match actual user IDs
3. Check that item/user IDs in bids match actual IDs

```bash
# Use jq to validate references
jq '.items[] | select(.ownerId | IN(.users[].id) | not)' data/sqlite-export.json
```

---

### Error: "Found existing records"

**Problem:** Database already contains records with matching IDs

**Solutions:**

**Option 1:** Use skip duplicates mode
```bash
npx ts-node scripts/import-postgres-data.ts --skip-duplicates
```

**Option 2:** Clear existing data
```sql
TRUNCATE TABLE "Bid", "Item", "User" CASCADE;
```

**Option 3:** Export with different IDs (if appropriate)

---

### Error: "Connection refused" or "Database connection failed"

**Problem:** Cannot connect to PostgreSQL

**Solutions:**

1. **Check PostgreSQL is running:**
```bash
# On Linux/Mac
pg_isready

# Start PostgreSQL if needed
sudo service postgresql start
```

2. **Verify DATABASE_URL in .env:**
```env
# Check format
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public"

# Common issues:
# - Wrong password
# - Wrong port (default is 5432)
# - Database doesn't exist
# - User doesn't have permissions
```

3. **Test connection manually:**
```bash
psql -U postgres -d freebay -h localhost -p 5432
```

4. **Check firewall/network settings**

---

### Error: "Unique constraint violation"

**Problem:** Duplicate email or other unique field

**Solutions:**

1. Check for duplicate emails in source data:
```bash
jq '[.users[].email] | group_by(.) | map(select(length > 1))' data/sqlite-export.json
```

2. Clean duplicates before import

3. Use `--skip-duplicates` flag to handle conflicts

---

### Performance Issues (Large Datasets)

**Problem:** Import is slow with thousands of records

**Solutions:**

1. **Increase transaction timeout** (in script):
```typescript
await prisma.$transaction(async (tx) => {
  // ... import code
}, {
  timeout: 300000, // 5 minutes instead of 60 seconds
});
```

2. **Use batch operations** for large datasets (modify script to use `createMany` for non-duplicate imports)

3. **Disable indexes temporarily:**
```sql
-- Before import
DROP INDEX IF EXISTS "Item_createdAt_idx";
DROP INDEX IF EXISTS "Item_endTime_idx";
-- ... other indexes

-- After import, recreate indexes
CREATE INDEX "Item_createdAt_idx" ON "Item"("createdAt" DESC);
-- ... other indexes
```

4. **Import in chunks** (split large export into smaller files)

---

## Advanced Usage

### Custom Export File Location

Modify the script to use a different file path:

```typescript
// In scripts/import-postgres-data.ts
// Change this line:
const dataPath = resolve(process.cwd(), 'data', 'sqlite-export.json');

// To:
const dataPath = process.argv[2] || resolve(process.cwd(), 'data', 'sqlite-export.json');
```

Then run:
```bash
npx ts-node scripts/import-postgres-data.ts /path/to/custom-export.json
```

---

### Dry Run Mode

To validate without importing, you can modify the script to skip the actual import:

```typescript
// Add before importData() call in main():
const dryRun = process.argv.includes('--dry-run');
if (dryRun) {
  console.log('DRY RUN MODE - No data will be imported');
  console.log('Validation passed. Import would succeed.');
  process.exit(0);
}
```

Usage:
```bash
npx ts-node scripts/import-postgres-data.ts --dry-run
```

---

### Logging to File

Redirect output to a log file:

```bash
npx ts-node scripts/import-postgres-data.ts 2>&1 | tee import-log.txt
```

This saves output to `import-log.txt` while still showing it on screen.

---

### Import with Transformation

If you need to transform data during import, modify the create statements:

```typescript
// Example: Convert prices from cents to dollars
await tx.item.create({
  data: {
    // ... other fields
    startingPrice: item.startingPrice / 100,  // Convert cents to dollars
    currentPrice: item.currentPrice / 100,
    // ... rest of fields
  },
});
```

---

## Best Practices

1. **Always backup before import:**
   ```bash
   pg_dump -U postgres -d freebay > backup_$(date +%Y%m%d_%H%M%S).sql
   ```

2. **Test with sample data first:**
   - Use `sqlite-export-example.json` to test the process
   - Verify in a development database first

3. **Check counts before and after:**
   - Note record counts from source database
   - Verify they match after import

4. **Monitor disk space:**
   - Large imports may require significant temporary space
   - PostgreSQL needs space for transaction logs

5. **Use transactions:**
   - Never disable the transaction wrapper
   - It ensures data consistency

6. **Validate relationships:**
   - Always verify foreign keys after import
   - Check for orphaned records

---

## Exit Codes

The script returns specific exit codes:

- `0` - Success
- `1` - Failure (validation error, import error, or exception)

Use in automation:
```bash
if npx ts-node scripts/import-postgres-data.ts; then
  echo "Import successful"
  # Continue with next steps
else
  echo "Import failed"
  # Send alert, cleanup, etc.
fi
```

---

## Security Notes

1. **Never commit export files with real data** to version control
2. **Add to .gitignore:**
   ```
   data/sqlite-export.json
   data/*.json
   !data/sqlite-export-example.json
   ```

3. **Protect DATABASE_URL:**
   - Never commit `.env` file
   - Use environment-specific credentials

4. **Hash passwords:**
   - Ensure exported passwords are already hashed
   - Never import plain-text passwords

---

## Support

For issues or questions:

1. Check this troubleshooting guide
2. Verify all prerequisites are met
3. Test with example data first
4. Check PostgreSQL and Prisma logs

Common log locations:
- PostgreSQL: `/var/log/postgresql/`
- Prisma: Console output
- Application: `import-log.txt` (if using file logging)
