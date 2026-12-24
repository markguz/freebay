/**
 * GET /api/admin/roles
 *
 * List all roles with permission counts and user counts
 * Requires: VIEW_SYSTEM_METRICS permission
 */

import { NextRequest, NextResponse } from "next/server"
import { withRBAC } from "@/lib/rbac/middleware"
import prisma from "@/lib/prisma"
import type { RoleWithStats } from "@/lib/rbac/types"

export const dynamic = "force-dynamic"

async function getRolesHandler(request: NextRequest): Promise<NextResponse> {
  try {
    // Fetch all roles with counts
    const roles = await prisma.role.findMany({
      include: {
        _count: {
          select: {
            users: true,
            permissions: true,
          },
        },
      },
      orderBy: {
        level: "desc", // ADMIN first, then SELLER, then BUYER
      },
    })

    // Transform to RoleWithStats format
    const roleStats: RoleWithStats[] = roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      level: role.level,
      userCount: role._count.users,
      permissionCount: role._count.permissions,
    }))

    return NextResponse.json(
      {
        roles: roleStats,
      },
      { status: 200 }
    )
  } catch (error) {
    console.error("Error fetching roles:", error)
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "Failed to fetch roles",
      },
      { status: 500 }
    )
  }
}

export const GET = withRBAC(getRolesHandler, {
  requiredPermission: "VIEW_SYSTEM_METRICS",
  verifyFresh: true,
})
