import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

/**
 * Resolve trusted HTTPS redirect host from NEXTAUTH_URL to prevent Host Header Injection.
 */
function getTrustedOrigin(): URL | null {
  const configured = process.env.NEXTAUTH_URL
  if (!configured) return null
  try {
    return new URL(configured)
  } catch {
    return null
  }
}

/**
 * Proxy for security headers, HTTPS enforcement, and API rate limiting.
 * Runs on the Node.js runtime without importing Prisma/auth dependencies.
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const method = request.method.toUpperCase()

  // Enforce HTTPS in production using trusted configured host (prevents Host Header Injection)
  if (
    process.env.NODE_ENV === "production" &&
    request.headers.get("x-forwarded-proto") === "http"
  ) {
    const trusted = getTrustedOrigin()
    if (trusted) {
      const target = new URL(
        `${pathname}${request.nextUrl.search}`,
        `https://${trusted.host}`
      )
      return NextResponse.redirect(target, { status: 301 })
    }
  }

  // Apply rate limiting to sensitive auth and mutating API routes
  const ip = getClientIp(request.headers)
  let rateLimitResult = null

  if (pathname === "/api/auth/register" && method === "POST") {
    // 5 registration attempts per 15 minutes per IP
    rateLimitResult = checkRateLimit(`auth:register:${ip}`, 5, 15 * 60 * 1000)
  } else if (
    pathname.startsWith("/api/auth/callback") ||
    pathname === "/api/auth/link-account"
  ) {
    // 20 auth callback / linking requests per 15 minutes per IP
    rateLimitResult = checkRateLimit(`auth:callback:${ip}`, 20, 15 * 60 * 1000)
  } else if (
    pathname.startsWith("/api/items/") &&
    (pathname.endsWith("/bids") ||
      pathname.endsWith("/purchase") ||
      pathname.endsWith("/images")) &&
    method !== "GET"
  ) {
    // 30 write actions per minute per IP on bidding/purchasing/image uploads
    rateLimitResult = checkRateLimit(`api:items-write:${ip}`, 30, 60 * 1000)
  }

  if (rateLimitResult && !rateLimitResult.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000)
    )
    return NextResponse.json(
      {
        error: "Too Many Requests",
        message: "Rate limit exceeded. Please try again later.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rateLimitResult.limit),
          "X-RateLimit-Remaining": "0",
        },
      }
    )
  }

  const response = NextResponse.next()

  // Security Headers
  // ================

  // Prevent clickjacking attacks
  response.headers.set("X-Frame-Options", "DENY")

  // Prevent MIME type sniffing
  response.headers.set("X-Content-Type-Options", "nosniff")

  // Disable legacy XSS auditor (per OWASP recommendation; rely on CSP)
  response.headers.set("X-XSS-Protection", "0")

  // Content Security Policy — disallow 'unsafe-eval' in production
  const scriptSrc =
    process.env.NODE_ENV === "production"
      ? "script-src 'self' 'unsafe-inline' https://apis.google.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com"

  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' https:",
      "frame-src 'self' https://accounts.google.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self' https://accounts.google.com",
      "object-src 'none'",
    ].join("; ")
  )

  // HSTS - Force HTTPS for future requests in production
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    )
  }

  // Referrer Policy
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")

  // Permissions Policy
  response.headers.set(
    "Permissions-Policy",
    "geolocation=(), microphone=(), camera=(), payment=()"
  )

  if (rateLimitResult) {
    response.headers.set("X-RateLimit-Limit", String(rateLimitResult.limit))
    response.headers.set(
      "X-RateLimit-Remaining",
      String(rateLimitResult.remaining)
    )
  }

  return response
}

// Configure which routes to apply proxy to
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
}
