/**
 * GET /api/admin/dashboard/stats
 *
 * Dashboard statistics for admin panel
 * Requires: VIEW_SYSTEM_METRICS permission
 *
 * Returns:
 * - Total users by role
 * - Total listings (all, active)
 * - Total purchases
 * - Recent user registrations
 */

import { NextRequest, NextResponse } from "next/server"
import { withRBAC } from "@/lib/rbac/middleware"
import prisma from "@/lib/prisma"
import type { DashboardStats, UserListItem } from "@/lib/rbac/types"

export const dynamic = "force-dynamic"

async function getDashboardStatsHandler(
  request: NextRequest
): Promise<NextResponse> {
  try {
    // Fetch statistics in parallel
    const [
      totalUsers,
      usersByRole,
      totalListings,
      activeListings,
      totalPurchases,
      recentUsersData,
    ] = await Promise.all([
      // Total users
      prisma.user.count(),

      // Users by role
      prisma.role.findMany({
        select: {
          name: true,
          _count: {
            select: {
              users: true,
            },
          },
        },
      }),

      // Total listings
      prisma.item.count(),

      // Active listings
      prisma.item.count({
        where: {
          status: "ACTIVE",
        },
      }),

      // Total purchases
      prisma.purchase.count(),

      // Recent users (last 10)
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          image: true,
          createdAt: true,
          role: {
            select: {
              name: true,
            },
          },
          _count: {
            select: {
              items: true,
              purchases: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 10,
      }),
    ])

    // Transform usersByRole to record
    const usersByRoleRecord: Record<string, number> = {}
    usersByRole.forEach((role) => {
      usersByRoleRecord[role.name] = role._count.users
    })

    // Transform recent users
    const recentUsers: UserListItem[] = recentUsersData.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      role: user.role.name,
      createdAt: user.createdAt,
      listingCount: user._count.items,
      purchaseCount: user._count.purchases,
    }))

    const stats: DashboardStats = {
      totalUsers,
      usersByRole: usersByRoleRecord,
      totalListings,
      activeListings,
      totalPurchases,
      recentUsers,
    }

    return NextResponse.json(stats, { status: 200 })
  } catch (error) {
    console.error("Error fetching dashboard stats:", error)
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "Failed to fetch dashboard statistics",
      },
      { status: 500 }
    )
  }
}

export const GET = withRBAC(getDashboardStatsHandler, {
  requiredPermission: "VIEW_SYSTEM_METRICS",
  verifyFresh: true,
})
