import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import Google from "next-auth/providers/google"
import prisma from "@/lib/prisma"
import bcrypt from "bcryptjs"

// Re-sync role & permissions from DB at least every 5 minutes
const PERMISSIONS_REFRESH_INTERVAL_MS = 5 * 60 * 1000
const MAX_PASSWORD_LENGTH = 72 // bcryptjs silently truncates beyond 72 bytes

declare module "next-auth" {
  interface User {
    id: string
    role?: string
    permissions?: string[]
  }
  interface Session {
    user: User & {
      id: string
      role: string
      permissions: string[]
    }
  }
  interface JWT {
    id: string
    role?: string
    permissions?: string[]
    permissionsCheckedAt?: number
    revoked?: boolean
  }
}

async function fetchUserAuthz(where: { id?: string; email?: string }) {
  const uniqueWhere = where.id
    ? { id: where.id }
    : { email: where.email! }

  return prisma.user.findUnique({
    where: uniqueWhere,
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      role: {
        select: {
          name: true,
          permissions: {
            select: {
              permission: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  })
}

/**
 * NextAuth configuration with Google OAuth and Credentials providers.
 * Implements verified account linking, periodic DB role/permission refresh, and normalized emails.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
          scope: "openid email profile",
        },
      },
    }),
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (
          typeof credentials?.email !== "string" ||
          typeof credentials?.password !== "string" ||
          !credentials.email ||
          !credentials.password
        ) {
          return null
        }

        if (credentials.password.length > MAX_PASSWORD_LENGTH) {
          return null
        }

        const normalizedEmail = credentials.email.toLowerCase().trim()

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        })

        if (!user || !user.password) {
          return null
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        )

        if (isPasswordValid) {
          return { id: user.id, name: user.name, email: user.email }
        }

        return null
      },
    }),
  ],
  callbacks: {
    /**
     * JWT Callback
     * Loads user ID, role, and permissions on sign-in and refreshes periodically
     * from PostgreSQL so revoked roles/accounts do not persist indefinitely.
     */
    async jwt({ token, user, account, trigger }) {
      const now = Date.now()

      if (user) {
        const dbUser =
          account?.provider && account.provider !== "credentials"
            ? await fetchUserAuthz({ email: user.email!.toLowerCase().trim() })
            : await fetchUserAuthz({ id: user.id })

        if (dbUser) {
          token.id = dbUser.id
          token.email = dbUser.email
          token.name = dbUser.name
          token.picture = dbUser.image
          token.role = dbUser.role?.name || "BUYER"
          token.permissions =
            dbUser.role?.permissions?.map((rp) => rp.permission.name) || []
          token.permissionsCheckedAt = now
          token.revoked = false
        } else {
          console.error("JWT callback - Database user not found during sign-in")
          token.id = ""
          token.role = undefined
          token.permissions = []
          token.revoked = true
        }
      } else if (
        token.id &&
        (trigger === "update" ||
          !token.permissionsCheckedAt ||
          now - (token.permissionsCheckedAt as number) >
            PERMISSIONS_REFRESH_INTERVAL_MS)
      ) {
        // Periodic refresh of role & permissions from DB
        try {
          const dbUser = await fetchUserAuthz({ id: token.id as string })
          if (dbUser) {
            token.role = dbUser.role?.name || "BUYER"
            token.permissions =
              dbUser.role?.permissions?.map((rp) => rp.permission.name) || []
            token.permissionsCheckedAt = now
            token.revoked = false
          } else {
            // User was deleted from DB — revoke session claims
            token.id = ""
            token.role = undefined
            token.permissions = []
            token.revoked = true
          }
        } catch (error) {
          console.error("JWT callback - Failed to refresh user permissions:", error)
        }
      }

      if (account?.provider) {
        token.provider = account.provider
      }

      return token
    },

    /**
     * Session Callback
     * Projects verified user ID, role, and permissions from JWT to session object.
     */
    async session({ session, token }) {
      if (token.revoked || !token.id) {
        session.user.id = ""
        session.user.role = ""
        session.user.permissions = []
        return session
      }

      if (session.user && token.id) {
        session.user.id = token.id as string
        session.user.role = (token.role as string) || "BUYER"
        session.user.permissions = (token.permissions as string[]) || []
      }
      return session
    },

    /**
     * SignIn Callback
     * Enforces email verification on OAuth providers and prevents silent
     * pre-account takeover against unverified password accounts.
     */
    async signIn({ user, account, profile }) {
      try {
        // Allow credentials-based sign in
        if (!account?.provider || account.provider === "credentials") {
          return true
        }

        // Ensure we have required OAuth data
        if (!user.email || !account.provider || !account.providerAccountId) {
          console.error("OAuth sign-in rejected: missing required provider data")
          return false
        }

        // Require verified email from OAuth provider (e.g. Google email_verified === true)
        const isEmailVerified =
          profile && "email_verified" in profile
            ? Boolean(profile.email_verified)
            : false

        if (!isEmailVerified) {
          console.error("OAuth sign-in rejected: provider email is not verified")
          return "/login?error=OAuthSignin"
        }

        const normalizedEmail = user.email.toLowerCase().trim()

        // Check if user exists with this normalized email
        const existingUser = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          include: { accounts: true },
        })

        if (existingUser) {
          // Check if this exact OAuth account is already linked
          const accountExists = existingUser.accounts.find(
            (acc) =>
              acc.provider === account.provider &&
              acc.providerAccountId === account.providerAccountId
          )

          if (accountExists) {
            await prisma.user.update({
              where: { id: existingUser.id },
              data: {
                name: user.name || existingUser.name,
                image: user.image || existingUser.image,
                updatedAt: new Date(),
              },
            })
            return true
          }

          // Check if user has a different OAuth provider linked
          const otherOAuthAccount = existingUser.accounts.find(
            (acc) => acc.type === "oauth" && acc.provider !== account.provider
          )

          if (otherOAuthAccount) {
            return "/login?error=AccountLinked"
          }

          // Prevent pre-account takeover: do not silently link an OAuth provider to an
          // existing password-based account whose email was never verified.
          if (existingUser.password && !existingUser.emailVerified) {
            return `/login?error=OAuthAccountNotLinked&email=${encodeURIComponent(normalizedEmail)}`
          }

          // Existing verified user — link this OAuth account
          await prisma.account.create({
            data: {
              userId: existingUser.id,
              type: "oauth",
              provider: account.provider,
              providerAccountId: account.providerAccountId,
              access_token: account.access_token || undefined,
              refresh_token: account.refresh_token || undefined,
              expires_at: account.expires_at || undefined,
              token_type: account.token_type || undefined,
              scope: account.scope || undefined,
              id_token: account.id_token || undefined,
              session_state: (account.session_state as string) || undefined,
            },
          })

          await prisma.user.update({
            where: { id: existingUser.id },
            data: {
              name: user.name || existingUser.name,
              image: user.image || existingUser.image,
              emailVerified: existingUser.emailVerified ?? new Date(),
              updatedAt: new Date(),
            },
          })

          return true
        }

        // New OAuth user — fetch default BUYER role
        const buyerRole = await prisma.role.findUnique({
          where: { name: "BUYER" },
        })

        if (!buyerRole) {
          console.error("CRITICAL: Default 'BUYER' role not found in database")
          return false
        }

        await prisma.user.create({
          data: {
            email: normalizedEmail,
            name: user.name || null,
            image: user.image || null,
            password: null,
            emailVerified: new Date(),
            roleId: buyerRole.id,
            accounts: {
              create: {
                type: "oauth",
                provider: account.provider,
                providerAccountId: account.providerAccountId,
                access_token: account.access_token || undefined,
                refresh_token: account.refresh_token || undefined,
                expires_at: account.expires_at || undefined,
                token_type: account.token_type || undefined,
                scope: account.scope || undefined,
                id_token: account.id_token || undefined,
                session_state: (account.session_state as string) || undefined,
              },
            },
          },
        })

        return true
      } catch (error) {
        console.error("Error during sign in:", {
          message: error instanceof Error ? error.message : String(error),
          code: (error as { code?: string })?.code,
        })
        return false
      }
    },

    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`
      } else if (new URL(url).origin === baseUrl) {
        return url
      }
      return baseUrl
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days (reduced from 30 days)
  },
  debug: false,
})
