# Role-Based Access Control (RBAC)

FreeBay uses a database-backed RBAC model defined in `prisma/schema.prisma`, seeded in `prisma/seed.ts`, and typed in `src/lib/rbac/types.ts`.

## System Roles

| Role | Level | Default? | Capabilities |
| :--- | :---: | :---: | :--- |
| `BUYER` | 10 | Yes | Browse items, place bids, claim/purchase Buy-It-Now items, view own purchases/bids, edit own profile |
| `SELLER` | 50 | No | All `BUYER` permissions plus create, edit, extend, cancel, and delete own listings |
| `ADMIN` | 100 | No | All permissions, including user/role management, system metrics, and moderation across all listings |

## Canonical Permissions (`PERMISSIONS` in `src/lib/rbac`)

- **Listings**: `CREATE_LISTING`, `EDIT_OWN_LISTING`, `DELETE_OWN_LISTING`, `DELETE_ANY_LISTING`, `VIEW_ANY_LISTING`
- **Bidding & Purchases**: `PLACE_BID`, `PURCHASE_ITEM`, `VIEW_OWN_PURCHASES`, `VIEW_OWN_BIDS`
- **Users**: `EDIT_OWN_PROFILE`, `VIEW_OWN_PROFILE`, `MANAGE_USERS`, `VIEW_ANY_USER`
- **System**: `MANAGE_ROLES`, `VIEW_SYSTEM_METRICS`

## Middleware Usage

Wrap protected Next.js API route handlers with `withRBAC` from `@/lib/rbac`:

```ts
import { withRBAC, PERMISSIONS } from "@/lib/rbac"

export const GET = withRBAC(handler, {
  requiredPermission: PERMISSIONS.MANAGE_USERS,
  verifyFresh: true, // Re-queries PostgreSQL for live role/permissions
})
```

Client components can check permissions via `usePermissions()` in `src/hooks/usePermissions.ts`. Always enforce authorization on the server; client checks are for UI presentation only.
