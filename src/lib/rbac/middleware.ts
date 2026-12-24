/**
 * RBAC Middleware for API Routes
 *
 * Provides role-based access control for API endpoints using NextAuth session
 * and optional live database permission verification for privileged routes.
 */

import { auth } from "@/auth"
import { NextRequest, NextResponse } from "next/server"
import prisma from "@/lib/prisma"

/**
 * RBAC Options for middleware
 */
export interface RBACOptions {
  /** Required permission name (e.g., "MANAGE_USERS") */
  requiredPermission?: string
  /** Required role name (e.g., "ADMIN") */
  requiredRole?: string
  /** Allow self-access (for user-specific endpoints) */
  allowSelf?: boolean
  /** Custom user ID extractor for self-access checks */
  getUserId?: (request: NextRequest) => string | null
  /**
   * When true, queries PostgreSQL directly for the user's current role and permissions
   * instead of relying solely on cached JWT claims (recommended for admin endpoints).
   */
  verifyFresh?: boolean
}

/**
 * Audit log entry for role/permission changes
 */
export interface AuditLogEntry {
  action: string
  userId: string
  targetUserId?: string
  metadata: Record<string, unknown>
  timestamp: Date
}

/**
 * Route handler context with Next.js 16 async params
 */
export interface RouteHandlerContext<
  TParams extends Record<string, string> = Record<string, string>
> {
  params: Promise<TParams>
}

/**
 * HOC to protect API routes with RBAC
 */
export function withRBAC<
  TParams extends Record<string, string> = Record<string, string>
>(
  handler: (
    request: NextRequest,
    context?: RouteHandlerContext<TParams>
  ) => Promise<NextResponse>,
  options: RBACOptions = {}
) {
  return async (
    request: NextRequest,
    context?: RouteHandlerContext<TParams>
  ): Promise<NextResponse> => {
    try {
      const session = await auth()

      if (!session || !session.user || !session.user.id) {
        return NextResponse.json(
          { error: "Unauthorized", message: "Authentication required" },
          { status: 401 }
        )
      }

      let userRole = session.user.role
      let userPermissions = session.user.permissions || []

      // For privileged endpoints, verify live role & permissions directly from DB
      if (options.verifyFresh) {
        const dbUser = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: {
            id: true,
            role: {
              select: {
                name: true,
                permissions: {
                  select: {
                    permission: {
                      select: { name: true },
                    },
                  },
                },
              },
            },
          },
        })

        if (!dbUser) {
          return NextResponse.json(
            { error: "Unauthorized", message: "User account no longer exists" },
            { status: 401 }
          )
        }

        userRole = dbUser.role.name
        userPermissions = dbUser.role.permissions.map((rp) => rp.permission.name)
      }

      // Check if user has required role
      if (options.requiredRole && userRole !== options.requiredRole) {
        return NextResponse.json(
          {
            error: "Forbidden",
            message: `Required role: ${options.requiredRole}`,
          },
          { status: 403 }
        )
      }

      // Check if user has required permission
      if (options.requiredPermission) {
        const permitted = userPermissions.includes(options.requiredPermission)

        if (!permitted) {
          return NextResponse.json(
            {
              error: "Forbidden",
              message: `Required permission: ${options.requiredPermission}`,
            },
            { status: 403 }
          )
        }
      }

      // Check self-access if enabled
      if (options.allowSelf && options.getUserId) {
        const targetUserId = options.getUserId(request)
        if (targetUserId && targetUserId !== session.user.id) {
          const permitted = userPermissions.includes(
            options.requiredPermission || ""
          )
          if (!permitted) {
            return NextResponse.json(
              {
                error: "Forbidden",
                message: "Cannot access other users' resources",
              },
              { status: 403 }
            )
          }
        }
      }

      return await handler(request, context)
    } catch (error) {
      console.error("RBAC middleware error:", error)
      return NextResponse.json(
        {
          error: "Internal Server Error",
          message: "Authorization check failed",
        },
        { status: 500 }
      )
    }
  }
}

/**
 * Check if user has permission directly against the database
 */
export async function hasPermission(
  userId: string,
  permissionName: string
): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: {
          include: {
            permissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    })

    if (!user) return false

    return user.role.permissions.some(
      (rp) => rp.permission.name === permissionName
    )
  } catch (error) {
    console.error("Permission check error:", error)
    return false
  }
}

/**
 * Audit log for role/permission changes
 */
export async function auditLog(entry: AuditLogEntry): Promise<void> {
  try {
    console.log("AUDIT LOG:", {
      action: entry.action,
      userId: entry.userId,
      targetUserId: entry.targetUserId,
      metadata: entry.metadata,
      timestamp: entry.timestamp.toISOString(),
    })
  } catch (error) {
    console.error("Audit log error:", error)
  }
}
