/**
 * RBAC Library Exports
 *
 * Central export point for all RBAC functionality
 */

// Middleware
export { withRBAC, hasPermission, auditLog } from "./middleware"
export type { RBACOptions, AuditLogEntry } from "./middleware"

// Constants & Types
export { ROLES, PERMISSIONS } from "./types"
export type {
  SystemRole,
  PermissionName,
  UserWithRole,
  RoleWithStats,
  UserListItem,
  DashboardStats,
  PaginationParams,
  PaginatedResponse,
} from "./types"
