# FreeBay Architecture & Security Overview

## Stack
- **Frontend / API**: Next.js 14 App Router (`src/app/`), React 18, TypeScript (`strict: true`), Tailwind CSS v4, SWR
- **Authentication**: NextAuth v5 (`src/auth.ts`) with Credentials + Google OAuth providers and JWT sessions (7-day max age, 5-minute DB role/permission refresh)
- **Database**: PostgreSQL 16 via Prisma (`prisma/schema.prisma`, singleton client in `src/lib/prisma.ts`)
- **Edge Middleware**: `src/middleware.ts` (security headers, CSP, HTTPS redirect anchored to `NEXTAUTH_URL`, fixed-window rate limiting via `src/lib/rate-limit.ts`)

## API Routes

| Route | Methods | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Live PostgreSQL connectivity check |
| `/api/auth/[...nextauth]` | `GET`, `POST` | Public | NextAuth sign-in, callback, session endpoints |
| `/api/auth/register` | `POST` | Public (rate-limited) | Register new `BUYER` account |
| `/api/auth/link-account` | `POST` | Authenticated (self only) | Verify ownership before OAuth account linking |
| `/api/auth/user-profile` | `GET`, `PATCH` | Authenticated (self) | View and update display name |
| `/api/items` | `GET`, `POST` | Public (active) / `CREATE_LISTING` | Browse active items (owner/buyer filters require auth + ownership) / create listing |
| `/api/items/[id]` | `GET`, `PUT`, `PATCH`, `DELETE` | Public / `EDIT_OWN_LISTING` / `DELETE_OWN_LISTING` | View item, edit (pricing locked after first bid), cancel, or delete |
| `/api/items/[id]/bids` | `POST` | `PLACE_BID` | Place bid with `SELECT ... FOR UPDATE` row locking + conditional atomic update |
| `/api/items/[id]/purchase` | `POST` | `PURCHASE_ITEM` | Buy-It-Now / Free claim with row locking + atomic status transition |
| `/api/items/[id]/extend` | `POST` | `EDIT_OWN_LISTING` (owner/admin) | Extend active auction end time |
| `/api/items/[id]/images` | `GET`, `POST`, `PATCH` | Public / `EDIT_OWN_LISTING` (owner/admin) | Fetch, upload (magic-byte validated, UUID filenames), and reorder gallery images |
| `/api/items/[id]/images/[imageId]` | `DELETE` | `EDIT_OWN_LISTING` (owner/admin) | Delete image with path containment verification |
| `/api/admin/users` | `GET` | `MANAGE_USERS` (`verifyFresh`) | Paginated, filtered user listing |
| `/api/admin/users/[id]/role` | `PUT` | `MANAGE_ROLES` (`verifyFresh`) | Update user role (prevents admin self-demotion) |
| `/api/admin/roles` | `GET` | `VIEW_SYSTEM_METRICS` (`verifyFresh`) | Role counts and stats |
| `/api/admin/dashboard/stats` | `GET` | `VIEW_SYSTEM_METRICS` (`verifyFresh`) | Marketplace metrics and recent registrations |

## Security Controls
- **Public User Projections**: Public item/bid responses expose only `{ id, name, image }`—never password hashes or emails.
- **Upload Hardening**: Binary magic-byte checks (JPEG, PNG, WebP, GIF), MIME match validation, batch pre-validation, UUID filenames with server-derived extensions, and strict directory containment on write/delete.
- **Transactional Integrity**: Bidding and Buy-It-Now purchases use PostgreSQL `FOR UPDATE` locks combined with conditional `updateMany` guards.
- **OAuth Account Linking**: Requires provider `email_verified` and refuses silent linking onto unverified password accounts.
- **Rate Limiting**: In-memory sliding/fixed-window limiter in `src/lib/rate-limit.ts` (replace with Redis for multi-instance production deployments).
