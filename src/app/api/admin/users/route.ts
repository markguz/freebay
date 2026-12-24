/**
 * GET /api/admin/users
 *
 * List all users with roles, pagination, and filtering
 * Requires: MANAGE_USERS permission (ADMIN role)
 */

import { NextRequest, NextResponse } from "next/server"
import { withRBAC } from "@/lib/rbac/middleware"
import { Prisma } from "@prisma/client"
import prisma from "@/lib/prisma"
import type { UserListItem, PaginatedResponse } from "@/lib/rbac/types"

export const dynamic = "force-dynamic"

async function getUsersHandler(request: NextRequest): Promise<NextResponse> {
  try {
    const searchParams = request.nextUrl.searchParams

    // Parse and strictly validate pagination, sortBy, and sortOrder parameters
    const rawPage = Number.parseInt(searchParams.get("page") || "1", 10)
    const rawLimit = Number.parseInt(searchParams.get("limit") || "10", 10)
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1
    const limit =
      Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, rawLimit) : 10
    const search = (searchParams.get("search") || "").trim().slice(0, 100)
    const roleFilter = (searchParams.get("role") || "").trim().slice(0, 50)

    const ALLOWED_SORT_BY = ["createdAt", "name", "email"] as const
    const ALLOWED_SORT_ORDER = ["asc", "desc"] as const
    const requestedSortBy = searchParams.get("sortBy") || "createdAt"
    const requestedSortOrder = searchParams.get("sortOrder") || "desc"

    const sortBy = (ALLOWED_SORT_BY as readonly string[]).includes(requestedSortBy)
      ? (requestedSortBy as (typeof ALLOWED_SORT_BY)[number])
      : "createdAt"
    const sortOrder = (ALLOWED_SORT_ORDER as readonly string[]).includes(requestedSortOrder)
      ? (requestedSortOrder as (typeof ALLOWED_SORT_ORDER)[number])
      : "desc"

    // Build where clause for filtering
    const where: Prisma.UserWhereInput = {}

    // Search filter (email or name)
    if (search) {
      where.OR = [
        { email: { contains: search, mode: "insensitive" } },
        { name: { contains: search, mode: "insensitive" } },
      ]
    }

    // Role filter
    if (roleFilter) {
      where.role = {
        name: roleFilter,
      }
    }

    // Get total count for pagination
    const total = await prisma.user.count({ where })

    // Fetch users with role and counts
    const users = await prisma.user.findMany({
      where,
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
        [sortBy]: sortOrder,
      },
      skip: (page - 1) * limit,
      take: limit,
    })

    // Transform to UserListItem format
    const userList: UserListItem[] = users.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      role: user.role.name,
      createdAt: user.createdAt,
      listingCount: user._count.items,
      purchaseCount: user._count.purchases,
    }))

    const response: PaginatedResponse<UserListItem> = {
      data: userList,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }

    return NextResponse.json(response, { status: 200 })
  } catch (error) {
    console.error("Error fetching users:", error)
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "Failed to fetch users",
      },
      { status: 500 }
    )
  }
}

export const GET = withRBAC(getUsersHandler, {
  requiredPermission: "MANAGE_USERS",
  verifyFresh: true,
})
