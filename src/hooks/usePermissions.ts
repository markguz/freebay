/**
 * usePermissions Hook
 *
 * Client-side hook for checking user permissions
 * Uses NextAuth session to access user role and permissions
 */

"use client"

import { useSession } from "next-auth/react"
import { useMemo } from "react"

/**
 * Hook to check user permissions on the client side
 *
 * @returns Object with permission checking utilities
 *
 * @example
 * ```tsx
 * const { hasPermission, hasRole, isAdmin, permissions } = usePermissions()
 *
 * if (hasPermission("MANAGE_USERS")) {
 *   // Show admin UI
 * }
 *
 * if (isAdmin) {
 *   // Show admin dashboard
 * }
 * ```
 */
export function usePermissions() {
  const { data: session, status } = useSession()

  const user = session?.user

  const permissions = useMemo(() => {
    return user?.permissions || []
  }, [user?.permissions])

  const role = useMemo(() => {
    return user?.role || null
  }, [user?.role])

  /**
   * Check if user has a specific permission
   */
  const hasPermission = (permissionName: string): boolean => {
    return permissions.includes(permissionName)
  }

  /**
   * Check if user has a specific role
   */
  const hasRole = (roleName: string): boolean => {
    return role === roleName
  }

  /**
   * Check if user has any of the specified permissions
   */
  const hasAnyPermission = (permissionNames: string[]): boolean => {
    return permissionNames.some((p) => permissions.includes(p))
  }

  /**
   * Check if user has all of the specified permissions
   */
  const hasAllPermissions = (permissionNames: string[]): boolean => {
    return permissionNames.every((p) => permissions.includes(p))
  }

  /**
   * Check if user is an admin
   */
  const isAdmin = useMemo(() => {
    return role === "ADMIN"
  }, [role])

  /**
   * Check if user is authenticated
   */
  const isAuthenticated = status === "authenticated"

  /**
   * Check if session is loading
   */
  const isLoading = status === "loading"

  return {
    permissions,
    role,
    user,
    hasPermission,
    hasRole,
    hasAnyPermission,
    hasAllPermissions,
    isAdmin,
    isAuthenticated,
    isLoading,
  }
}
