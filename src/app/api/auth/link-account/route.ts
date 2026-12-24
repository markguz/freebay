import { auth } from "@/auth"
import prisma from "@/lib/prisma"
import { NextRequest, NextResponse } from "next/server"

const VALID_PROVIDERS = ["google", "github", "discord"] as const

/**
 * POST /api/auth/link-account
 * Verifies ownership before preparing an OAuth account link for the signed-in user.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id || !session?.user?.email) {
      return NextResponse.json(
        { message: "Unauthorized - please sign in" },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { email, provider } = body

    if (
      typeof email !== "string" ||
      typeof provider !== "string" ||
      !email.trim() ||
      !provider.trim()
    ) {
      return NextResponse.json(
        { message: "Missing required fields: email, provider" },
        { status: 400 }
      )
    }

    if (!VALID_PROVIDERS.includes(provider as (typeof VALID_PROVIDERS)[number])) {
      return NextResponse.json(
        { message: `Invalid provider: ${provider}` },
        { status: 400 }
      )
    }

    // Check ownership BEFORE querying DB to prevent account/provider enumeration
    const normalizedEmail = email.toLowerCase().trim()
    const sessionEmail = session.user.email.toLowerCase().trim()

    if (normalizedEmail !== sessionEmail) {
      return NextResponse.json(
        { message: "Unable to link account at this time" },
        { status: 403 }
      )
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { accounts: true },
    })

    if (!user || user.email.toLowerCase().trim() !== normalizedEmail) {
      return NextResponse.json(
        { message: "Unable to link account at this time" },
        { status: 403 }
      )
    }

    const existingAccount = user.accounts.find(
      (acc) => acc.provider === provider
    )

    if (existingAccount) {
      return NextResponse.json(
        { message: `${provider} account is already linked to this email` },
        { status: 409 }
      )
    }

    // Mark email as verified once user proves credentials ownership for their own session
    if (!user.emailVerified) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date() },
      })
    }

    return NextResponse.json(
      {
        message: "Account linking verified",
        userId: user.id,
        email: user.email,
        provider,
      },
      { status: 200 }
    )
  } catch (error) {
    console.error("Error linking account:", error)
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}
