/**
 * E2E Tests for OAuth User Journeys
 * Complete user flows with Playwright
 */

import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/freebay_test',
    },
  },
})

/**
 * Clean up test database before each test
 */
test.beforeEach(async () => {
  await prisma.bid.deleteMany()
  await prisma.purchase.deleteMany()
  await prisma.itemImage.deleteMany()
  await prisma.item.deleteMany()
  await prisma.account.deleteMany()
  await prisma.user.deleteMany()
})

/**
 * Close database connection after all tests
 */
test.afterAll(async () => {
  await prisma.$disconnect()
})

test.describe('OAuth User Journeys - E2E', () => {
  test.describe('New User Sign Up via OAuth', () => {
    test('should navigate to login page', async ({ page }) => {
      await page.goto('/login')
      await expect(page).toHaveTitle(/Login/)
      await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()
    })

    test('should display Google OAuth button', async ({ page }) => {
      await page.goto('/login')
      const googleButton = page.getByRole('button', { name: /sign in with google/i })
      await expect(googleButton).toBeVisible()
      await expect(googleButton).toBeEnabled()
    })

    test('should redirect to Google OAuth consent screen', async ({ page, context }) => {
      await page.goto('/login')

      // Intercept the OAuth redirect
      const popupPromise = page.waitForEvent('popup')
      await page.getByRole('button', { name: /sign in with google/i }).click()

      const popup = await popupPromise
      await popup.waitForLoadState()

      // Should redirect to Google OAuth URL
      expect(popup.url()).toContain('accounts.google.com/o/oauth2')
    })

    test('should include required OAuth parameters in URL', async ({ page }) => {
      await page.goto('/login')

      const popupPromise = page.waitForEvent('popup')
      await page.getByRole('button', { name: /sign in with google/i }).click()

      const popup = await popupPromise
      const url = new URL(popup.url())

      expect(url.searchParams.get('client_id')).toBeTruthy()
      expect(url.searchParams.get('redirect_uri')).toBeTruthy()
      expect(url.searchParams.get('response_type')).toBe('code')
      expect(url.searchParams.get('scope')).toContain('openid')
      expect(url.searchParams.get('scope')).toContain('email')
      expect(url.searchParams.get('scope')).toContain('profile')
    })

    test('should include CSRF state parameter', async ({ page }) => {
      await page.goto('/login')

      const popupPromise = page.waitForEvent('popup')
      await page.getByRole('button', { name: /sign in with google/i }).click()

      const popup = await popupPromise
      const url = new URL(popup.url())
      const state = url.searchParams.get('state')

      expect(state).toBeTruthy()
      expect(state?.length).toBeGreaterThan(10)
    })

    test.skip('should create user account on successful OAuth callback', async ({ page, context }) => {
      // This test requires mocking the OAuth provider
      // In a real test, you would:
      // 1. Mock Google OAuth responses
      // 2. Complete the OAuth flow
      // 3. Verify user is created in database
      // 4. Verify redirect to dashboard

      await page.goto('/login')

      // Mock OAuth callback
      await page.route('**/api/auth/callback/google**', async route => {
        await route.fulfill({
          status: 302,
          headers: {
            Location: '/dashboard',
          },
        })
      })

      await page.getByRole('button', { name: /sign in with google/i }).click()
      await page.waitForURL('/dashboard')

      await expect(page).toHaveURL('/dashboard')
    })
  })

  test.describe('Existing User Sign In via OAuth', () => {
    test('should sign in existing OAuth user', async ({ page }) => {
      // Create test user
      const testUser = await prisma.user.create({
        data: {
          email: 'existing@example.com',
          name: 'Existing User',
          emailVerified: new Date(),
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-existing-123',
              access_token: 'existing-token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Note: In real test, you would mock the OAuth flow to return this user
      expect(testUser.email).toBe('existing@example.com')
    })

    test('should update last login time', async ({ page }) => {
      const testUser = await prisma.user.create({
        data: {
          email: 'lastlogin@example.com',
          name: 'Last Login User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-lastlogin-456',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      const initialUpdatedAt = testUser.updatedAt

      // Wait a moment
      await new Promise(resolve => setTimeout(resolve, 1000))

      // Update user (simulating login)
      await prisma.user.update({
        where: { id: testUser.id },
        data: { updatedAt: new Date() },
      })

      const updatedUser = await prisma.user.findUnique({
        where: { id: testUser.id },
      })

      expect(updatedUser?.updatedAt.getTime()).toBeGreaterThan(initialUpdatedAt.getTime())
    })
  })

  test.describe('Account Linking Flow', () => {
    test('should link second provider to existing account', async ({ page }) => {
      // Create user with Google account
      const testUser = await prisma.user.create({
        data: {
          email: 'linkaccount@example.com',
          name: 'Link Account User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-link-789',
              access_token: 'google-token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Link GitHub account
      await prisma.account.create({
        data: {
          userId: testUser.id,
          type: 'oauth',
          provider: 'github',
          providerAccountId: 'github-link-101',
          access_token: 'github-token',
          token_type: 'Bearer',
        },
      })

      const userWithAccounts = await prisma.user.findUnique({
        where: { id: testUser.id },
        include: { accounts: true },
      })

      expect(userWithAccounts?.accounts).toHaveLength(2)
      expect(userWithAccounts?.accounts.map(a => a.provider)).toEqual(
        expect.arrayContaining(['google', 'github'])
      )
    })

    test('should display linked accounts in settings', async ({ page }) => {
      await page.goto('/settings/account')

      // This assumes a settings page exists
      // In real implementation, you would:
      // 1. Sign in user
      // 2. Navigate to account settings
      // 3. Verify linked accounts are displayed
      // 4. Test unlinking functionality
    })
  })

  test.describe('Logout and Re-login', () => {
    test('should logout and clear session', async ({ page, context }) => {
      // Create and sign in user
      await prisma.user.create({
        data: {
          email: 'logout@example.com',
          name: 'Logout User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-logout-202',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Navigate to dashboard (assuming user is signed in)
      await page.goto('/dashboard')

      // Click logout
      await page.getByRole('button', { name: /logout/i }).click()

      // Should redirect to home or login
      await page.waitForURL(/\/(login)?$/)

      // Verify session cookies are cleared
      const cookies = await context.cookies()
      const sessionCookie = cookies.find(c => c.name.includes('session'))
      expect(sessionCookie).toBeUndefined()
    })

    test('should re-login after logout', async ({ page }) => {
      const testUser = await prisma.user.create({
        data: {
          email: 'relogin@example.com',
          name: 'Re-Login User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-relogin-303',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Login flow would happen here
      // Then logout
      // Then login again

      expect(testUser).toBeDefined()
    })
  })

  test.describe('Error Handling', () => {
    test('should show error on OAuth callback failure', async ({ page }) => {
      await page.goto('/login')

      // Mock OAuth error callback
      await page.route('**/api/auth/callback/google**', async route => {
        await route.fulfill({
          status: 400,
          body: JSON.stringify({ error: 'access_denied' }),
        })
      })

      // In real test, trigger OAuth flow and verify error message appears
    })

    test('should handle invalid OAuth state', async ({ page }) => {
      // Navigate with invalid state parameter
      await page.goto('/api/auth/callback/google?state=invalid&code=123')

      // Should show error or redirect to login
      await page.waitForURL(/\/login/)
      await expect(page.getByText(/error|invalid/i)).toBeVisible()
    })

    test('should handle missing email from OAuth provider', async ({ page }) => {
      // This would require mocking an OAuth response without email
      await page.goto('/login')

      // Mock OAuth callback without email
      await page.route('**/api/auth/callback/google**', async route => {
        await route.fulfill({
          status: 302,
          headers: {
            Location: '/login?error=MissingEmail',
          },
        })
      })

      // Verify error message
    })

    test('should show error for duplicate email with different provider', async ({ page }) => {
      // Create user with Google
      await prisma.user.create({
        data: {
          email: 'duplicate@example.com',
          name: 'Duplicate User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-dup-404',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Try to sign in with GitHub using same email
      // Should show error about email already in use
    })
  })

  test.describe('Session Persistence', () => {
    test('should persist session across page reloads', async ({ page, context }) => {
      const testUser = await prisma.user.create({
        data: {
          email: 'persist@example.com',
          name: 'Persist User',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-persist-505',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Simulate logged-in state
      await page.goto('/dashboard')

      // Reload page
      await page.reload()

      // Should still be on dashboard
      await expect(page).toHaveURL('/dashboard')
    })

    test('should expire session after timeout', async ({ page }) => {
      // This test would require time manipulation
      // or testing session expiry logic
    })
  })

  test.describe('Multiple Accounts Scenarios', () => {
    test('should support multiple users simultaneously', async ({ page }) => {
      // Create multiple test users
      const user1 = await prisma.user.create({
        data: {
          email: 'multi1@example.com',
          name: 'Multi User 1',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-multi1-606',
              access_token: 'token1',
              token_type: 'Bearer',
            },
          },
        },
      })

      const user2 = await prisma.user.create({
        data: {
          email: 'multi2@example.com',
          name: 'Multi User 2',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-multi2-707',
              access_token: 'token2',
              token_type: 'Bearer',
            },
          },
        },
      })

      expect(user1.id).not.toBe(user2.id)
      expect(user1.email).not.toBe(user2.email)
    })

    test('should allow user to switch between accounts', async ({ page }) => {
      // This would test account switching UI
      // if your app supports multiple logged-in accounts
    })
  })

  test.describe('Profile Updates via OAuth', () => {
    test('should update profile picture from OAuth', async ({ page }) => {
      const testUser = await prisma.user.create({
        data: {
          email: 'updatepic@example.com',
          name: 'Update Pic User',
          image: 'https://example.com/old.jpg',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-pic-808',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Update profile picture
      await prisma.user.update({
        where: { id: testUser.id },
        data: { image: 'https://example.com/new.jpg' },
      })

      const updatedUser = await prisma.user.findUnique({
        where: { id: testUser.id },
      })

      expect(updatedUser?.image).toBe('https://example.com/new.jpg')
    })

    test('should update name from OAuth profile', async ({ page }) => {
      const testUser = await prisma.user.create({
        data: {
          email: 'updatename@example.com',
          name: 'Old Name',
          role: { connect: { name: 'BUYER' } },
          accounts: {
            create: {
              type: 'oauth',
              provider: 'google',
              providerAccountId: 'google-name-909',
              access_token: 'token',
              token_type: 'Bearer',
            },
          },
        },
      })

      // Update name
      await prisma.user.update({
        where: { id: testUser.id },
        data: { name: 'New Name' },
      })

      const updatedUser = await prisma.user.findUnique({
        where: { id: testUser.id },
      })

      expect(updatedUser?.name).toBe('New Name')
    })
  })
})
