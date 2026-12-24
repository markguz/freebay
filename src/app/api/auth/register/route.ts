import prisma from "@/lib/prisma"
import { NextRequest, NextResponse } from "next/server"
import bcrypt from "bcryptjs"

/**
 * POST /api/auth/register
 * Creates a new user account with email and password
 *
 * Body:
 * - email: string - Valid email address
 * - password: string - Minimum 8 characters
 * - confirmPassword: string - Must match password
 *
 * Response:
 * - 201: User created successfully { email, id }
 * - 400: Validation error { message }
 * - 409: Email already exists { message }
 * - 500: Server error { message }
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json()
    const { email, password, confirmPassword } = body

    // Validate required fields
    if (!email || !password || !confirmPassword) {
      return NextResponse.json(
        { message: "Missing required fields: email, password, confirmPassword" },
        { status: 400 }
      )
    }

    // Validate input types
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof confirmPassword !== "string"
    ) {
      return NextResponse.json(
        { message: "Invalid input types - all fields must be strings" },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { message: "Invalid email format" },
        { status: 400 }
      )
    }

    // Validate password length & complexity (matches client rules and bcrypt 72-byte limit)
    if (password.length < 8) {
      return NextResponse.json(
        { message: "Password must be at least 8 characters long" },
        { status: 400 }
      )
    }

    if (password.length > 72) {
      return NextResponse.json(
        { message: "Password must not exceed 72 characters" },
        { status: 400 }
      )
    }

    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      return NextResponse.json(
        {
          message:
            "Password must contain at least one uppercase letter, one lowercase letter, and one number",
        },
        { status: 400 }
      )
    }

    // Check password confirmation
    if (password !== confirmPassword) {
      return NextResponse.json(
        { message: "Passwords do not match" },
        { status: 400 }
      )
    }

    // Normalize email to lowercase for consistency
    const normalizedEmail = email.toLowerCase().trim()

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    })

    if (existingUser) {
      return NextResponse.json(
        { message: "Email already registered" },
        { status: 409 }
      )
    }

    // Fetch the 'buyer' role from database
    const buyerRole = await prisma.role.findUnique({
      where: { name: "BUYER" },
    })

    // Handle case where buyer role doesn't exist
    if (!buyerRole) {
      console.error("CRITICAL: Default 'BUYER' role not found in database")
      return NextResponse.json(
        { message: "System configuration error: default role not found" },
        { status: 500 }
      )
    }

    // Hash password with bcryptjs (cost factor 12)
    const hashedPassword = await bcrypt.hash(password, 12)

    // Create new user with buyer role
    const newUser = await prisma.user.create({
      data: {
        email: normalizedEmail,
        password: hashedPassword,
        roleId: buyerRole.id,
      },
      select: {
        id: true,
        email: true,
        roleId: true,
      },
    })

    // Return success response
    return NextResponse.json(
      {
        email: newUser.email,
        id: newUser.id,
      },
      { status: 201 }
    )
  } catch (error) {
    // Log error for debugging but don't expose details to client
    console.error("Error during user registration:", error)

    // Check for specific Prisma errors
    if (error && typeof error === "object" && "code" in error) {
      // P2002 is Prisma's unique constraint violation error
      if (error.code === "P2002") {
        return NextResponse.json(
          { message: "Email already registered" },
          { status: 409 }
        )
      }
    }

    // Generic error response
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}
