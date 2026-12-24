/**
 * PUT /api/admin/users/[id]/role
 *
 * Change user's role
 * Requires: MANAGE_ROLES permission (ADMIN role)
 *
 * Validations:
 * - Role must exist in database
 * - Cannot self-demote (admins can't remove their own admin role)
 * - Audit logs the role change
 */

import { NextRequest, NextResponse } from "next/server"
import { withRBAC, auditLog } from "@/lib/rbac/middleware"
import { auth } from "@/auth"
import prisma from "@/lib/prisma"

async function updateUserRoleHandler(
  request: NextRequest,
  context?: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const params = context ? await context.params : undefined
  if (!params?.id) {
    return NextResponse.json(
      { error: "Bad Request", message: "User ID is required" },
      { status: 400 }
    )
  }
  try {
    const session = await auth()
    const userId = params.id
    const body = await request.json()

    // Validate request body
    if (!body.roleId && !body.roleName) {
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "Either roleId or roleName is required",
        },
        { status: 400 }
      )
    }

    // Prevent self-demotion
    if (userId === session?.user?.id) {
      const currentRole = session.user.role

      // Check if trying to demote from ADMIN
      if (currentRole === "ADMIN") {
        return NextResponse.json(
          {
            error: "Forbidden",
            message: "Admins cannot change their own role",
          },
          { status: 403 }
        )
      }
    }

    // Fetch target user to verify existence
    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: true,
      },
    })

    if (!targetUser) {
      return NextResponse.json(
        {
          error: "Not Found",
          message: "User not found",
        },
        { status: 404 }
      )
    }

    // Find role by ID or name
    const role = await prisma.role.findFirst({
      where: body.roleId
        ? { id: body.roleId }
        : { name: body.roleName },
    })

    if (!role) {
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "Invalid role",
        },
        { status: 400 }
      )
    }

    // Update user's role
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        roleId: role.id,
      },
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

    // Audit log the role change
    await auditLog({
      action: "ROLE_CHANGE",
      userId: session!.user!.id,
      targetUserId: userId,
      metadata: {
        oldRole: targetUser.role.name,
        newRole: role.name,
        userEmail: targetUser.email,
      },
      timestamp: new Date(),
    })

    return NextResponse.json(
      {
        message: "Role updated successfully",
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          name: updatedUser.name,
          role: updatedUser.role.name,
          permissions: updatedUser.role.permissions.map(
            (rp) => rp.permission.name
          ),
        },
      },
      { status: 200 }
    )
  } catch (error) {
    console.error("Error updating user role:", error)
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "Failed to update user role",
      },
      { status: 500 }
    )
  }
}

export const PUT = withRBAC(updateUserRoleHandler, {
  requiredPermission: "MANAGE_ROLES",
  verifyFresh: true,
})
