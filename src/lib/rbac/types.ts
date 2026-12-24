/**
 * RBAC Type Definitions & Constants
 *
 * Single source of truth for system roles and permissions, aligned with prisma/seed.ts.
 */

export const ROLES = {
  BUYER: "BUYER",
  SELLER: "SELLER",
  ADMIN: "ADMIN",
} as const

export type SystemRole = (typeof ROLES)[keyof typeof ROLES]

/**
 * Canonical database permission names (matching prisma/seed.ts)
 */
export const PERMISSIONS = {
  // Listing permissions
  CREATE_LISTING: "CREATE_LISTING",
  EDIT_OWN_LISTING: "EDIT_OWN_LISTING",
  DELETE_OWN_LISTING: "DELETE_OWN_LISTING",
  DELETE_ANY_LISTING: "DELETE_ANY_LISTING",
  VIEW_ANY_LISTING: "VIEW_ANY_LISTING",

  // Bidding & purchase permissions
  PLACE_BID: "PLACE_BID",
  PURCHASE_ITEM: "PURCHASE_ITEM",
  VIEW_OWN_PURCHASES: "VIEW_OWN_PURCHASES",
  VIEW_OWN_BIDS: "VIEW_OWN_BIDS",

  // User permissions
  EDIT_OWN_PROFILE: "EDIT_OWN_PROFILE",
  VIEW_OWN_PROFILE: "VIEW_OWN_PROFILE",
  MANAGE_USERS: "MANAGE_USERS",
  VIEW_ANY_USER: "VIEW_ANY_USER",

  // System permissions
  MANAGE_ROLES: "MANAGE_ROLES",
  VIEW_SYSTEM_METRICS: "VIEW_SYSTEM_METRICS",
} as const

export type PermissionName = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/**
 * User with role and permissions (as returned from database)
 */
export interface UserWithRole {
  id: string
  email: string
  name: string | null
  image: string | null
  createdAt: Date
  updatedAt: Date
  role: {
    id: string
    name: string
    level: number
    permissions: Array<{
      permission: {
        name: string
        description: string | null
      }
    }>
  }
}

/**
 * Role with permission count
 */
export interface RoleWithStats {
  id: string
  name: string
  description: string | null
  level: number
  userCount: number
  permissionCount: number
}

/**
 * User list item for admin dashboard
 */
export interface UserListItem {
  id: string
  email: string
  name: string | null
  image: string | null
  role: string
  createdAt: Date
  listingCount: number
  purchaseCount: number
}

/**
 * Dashboard statistics
 */
export interface DashboardStats {
  totalUsers: number
  usersByRole: Record<string, number>
  totalListings: number
  activeListings: number
  totalPurchases: number
  recentUsers: UserListItem[]
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number
  limit: number
  search?: string
  role?: string
  sortBy?: "createdAt" | "name" | "email"
  sortOrder?: "asc" | "desc"
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
