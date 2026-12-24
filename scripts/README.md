# Database Scripts

Collection of scripts for database operations: SQLite export, PostgreSQL import, and data verification.

## Quick Start

### Complete Migration: SQLite → PostgreSQL

```bash
# 1. Export from SQLite
npm run export:sqlite

# 2. Set up PostgreSQL
echo 'DATABASE_URL="postgresql://user:pass@localhost:5432/freebay"' > .env

# 3. Run migrations
npx prisma migrate dev --name init

# 4. Import data
npx ts-node scripts/import-postgres-data.ts

# 5. Verify import
npx ts-node scripts/verify-import.ts
```

---

## Available Scripts

### 1. export-sqlite-data.ts - SQLite Data Export

Exports all data from your SQLite database into a structured JSON file.

**Features:**

- ✅ Exports all users, items, and bids with complete field data
- ✅ Preserves all IDs, timestamps (createdAt, updatedAt), and relationships
- ✅ Includes data integrity checks (orphaned records detection)
- ✅ Provides detailed console output with counts and statistics
- ✅ Error handling with clear error messages
- ✅ Read-only database access (safe operation)
- ✅ JSON output with metadata and export timestamp

## Requirements

- Node.js and npm installed
- SQLite database at `prisma/dev.db`
- Dependencies installed (better-sqlite3 and @types/better-sqlite3)

## Installation

The required dependencies are already included in `package.json`:

```bash
npm install
```

## Usage

### Basic Usage

Run the export script from the project root:

```bash
npx ts-node --project scripts/tsconfig.json scripts/export-sqlite-data.ts
```

### Output Location

The script exports data to:
```
data/sqlite-export.json
```

### Expected Output

```
🚀 Starting SQLite data export...

📂 Database: /path/to/prisma/dev.db
📝 Output: /path/to/data/sqlite-export.json

🔍 Fetching data from database...

✓ Users: 1
✓ Items: 2
✓ Bids: 0

✅ Export completed successfully!

📊 Summary:
   Total Records: 3
   - Users: 1
   - Items: 2
   - Bids: 0

💾 Export saved to: /path/to/data/sqlite-export.json
📦 File size: 1.26 KB

🔍 Data Integrity Check:
   ✓ All items have valid owners
   ✓ All bids have valid references

✨ Done!
```

## JSON Output Format

The exported JSON file follows this structure:

```json
{
  "exportedAt": "2025-10-16T14:03:03.918Z",
  "database": "sqlite",
  "counts": {
    "users": 1,
    "items": 2,
    "bids": 0
  },
  "data": {
    "users": [
      {
        "id": "cmgspnjv80000103xy0z4gvdi",
        "email": "test@example.com",
        "name": "Test User",
        "password": "password",
        "createdAt": 1760576269653,
        "updatedAt": 1760576269653
      }
    ],
    "items": [
      {
        "id": "cmgspnjvl0001103x8w7ofstz",
        "name": "Old Laptop",
        "description": "A very old laptop, but still works.",
        "startingPrice": 50,
        "currentPrice": 50,
        "imageUrl": null,
        "startTime": 1760576269664,
        "endTime": 1761181069664,
        "ownerId": "cmgspnjv80000103xy0z4gvdi",
        "createdAt": 1760576269665,
        "updatedAt": 1760576269665
      }
    ],
    "bids": []
  }
}
```

## Data Structure

### Export Metadata
- **exportedAt**: ISO 8601 timestamp of when export was performed
- **database**: Database type (always "sqlite" for this script)
- **counts**: Record counts for each table

### Exported Tables

#### Users
All fields from the User model:
- `id` (String): Unique user identifier (CUID)
- `email` (String): User email address
- `name` (String | null): User display name
- `password` (String): Hashed password
- `createdAt` (Number): Unix timestamp in milliseconds
- `updatedAt` (Number): Unix timestamp in milliseconds

#### Items
All fields from the Item model:
- `id` (String): Unique item identifier (CUID)
- `name` (String): Item name
- `description` (String): Item description
- `startingPrice` (Number): Starting bid price
- `currentPrice` (Number): Current highest bid price
- `imageUrl` (String | null): Image URL
- `startTime` (Number): Auction start time (Unix timestamp)
- `endTime` (Number): Auction end time (Unix timestamp)
- `ownerId` (String): Reference to User.id
- `createdAt` (Number): Unix timestamp in milliseconds
- `updatedAt` (Number): Unix timestamp in milliseconds

#### Bids
All fields from the Bid model:
- `id` (String): Unique bid identifier (CUID)
- `amount` (Number): Bid amount
- `itemId` (String): Reference to Item.id
- `bidderId` (String): Reference to User.id
- `createdAt` (Number): Unix timestamp in milliseconds

## Data Integrity Checks

The script performs automatic integrity checks:

1. **Orphaned Items**: Checks if any items reference non-existent users
2. **Orphaned Bids**: Checks if any bids reference non-existent items or users

If issues are found, warnings are displayed in the output.

## Error Handling

The script handles common error scenarios:

- ❌ Database file not found
- ❌ Database read errors
- ❌ File system write errors
- ❌ Invalid data structures

All errors are logged with descriptive messages and the process exits with code 1.

## Verification Checklist

After running the export, verify:

- [ ] Output file exists at `data/sqlite-export.json`
- [ ] File size is reasonable (not empty, not corrupted)
- [ ] `counts` match expected record numbers
- [ ] All timestamps are preserved as Unix milliseconds
- [ ] All IDs are preserved exactly as stored
- [ ] No data integrity warnings appear
- [ ] JSON is valid and properly formatted

## Troubleshooting

### Database Not Found

```
❌ SQLite database not found at: /path/to/prisma/dev.db
```

**Solution**: Ensure the SQLite database exists at `prisma/dev.db`. If you've migrated to PostgreSQL, the old database file should still exist for this export.

### Permission Errors

If you encounter permission errors, ensure:
1. The database file has read permissions
2. The `data/` directory is writable

### TypeScript Errors

If you see TypeScript compilation errors:
```bash
# Clean install dependencies
rm -rf node_modules package-lock.json
npm install
```

---

### 2. import-postgres-data.ts - PostgreSQL Data Import

Imports SQLite JSON export into PostgreSQL database.

**Features:**
- Preserves all IDs and timestamps
- Validates data integrity before import
- Uses transactions (automatic rollback on error)
- Detects and prevents duplicates
- Comprehensive error reporting

**Usage:**
```bash
# Basic import (fail on duplicates)
npx ts-node scripts/import-postgres-data.ts

# Skip existing records
npx ts-node scripts/import-postgres-data.ts --skip-duplicates

# Log to file
npx ts-node scripts/import-postgres-data.ts 2>&1 | tee import-log.txt
```

**Exit Codes:**
- `0` - Success
- `1` - Failure

**Full Documentation:** See [IMPORT-GUIDE.md](./IMPORT-GUIDE.md)

---

### 3. verify-import.ts - Import Verification

Verifies data integrity after import.

**Checks:**
- Record counts
- Orphaned records (broken foreign keys)
- Email uniqueness
- Timestamp validity
- Bid amounts (positive values)
- Item prices (non-negative)
- Auction time logic

**Usage:**
```bash
npx ts-node scripts/verify-import.ts
```

**Exit Codes:**
- `0` - All checks passed
- `1` - One or more checks failed

---

## File Structure

```
scripts/
├── export-sqlite-data.ts       # SQLite export script
├── import-postgres-data.ts     # PostgreSQL import script
├── verify-import.ts            # Import verification script
├── tsconfig.json               # TypeScript config
├── README.md                   # This file
└── IMPORT-GUIDE.md            # Complete import documentation

data/
├── sqlite-export.json          # Your actual export (gitignored)
└── sqlite-export-example.json  # Example file format
```

---

## Original SQLite Export Documentation

### Import to PostgreSQL

After exporting, use the import script to load data into PostgreSQL:

1. Read `data/sqlite-export.json`
2. Connect to PostgreSQL via Prisma
3. Insert records using transactions
4. Validate data integrity

## Notes

- **Timestamps**: SQLite stores timestamps as Unix milliseconds (numbers), not ISO strings
- **Read-Only**: The script opens the database in read-only mode for safety
- **No Schema Changes**: This script doesn't modify the database or schema
- **Password Security**: Passwords are exported as-is (hashed). Consider security implications when sharing export files.

## License

Part of the FreeBay project.
