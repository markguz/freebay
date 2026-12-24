#!/usr/bin/env tsx
/**
 * Verification Script: Default Role Assignment
 *
 * This script verifies that the default 'buyer' role is properly configured
 * and can be assigned to new users during registration.
 */

import fs from 'fs'
import path from 'path'
import prisma from '../src/lib/prisma'

async function verifyRoleAssignment() {
  console.log('🔍 Verifying Default Role Assignment Implementation\n')

  try {
    // Step 1: Check if BUYER role exists
    console.log('1️⃣  Checking BUYER role existence...')
    const buyerRole = await prisma.role.findUnique({
      where: { name: 'BUYER' },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
      },
    })

    if (!buyerRole) {
      console.error('❌ BUYER role not found in database')
      console.log('   Run: npm run db:seed to create system roles')
      process.exit(1)
    }

    console.log('✅ BUYER role found:')
    console.log(`   - ID: ${buyerRole.id}`)
    console.log(`   - Name: ${buyerRole.name}`)
    console.log(`   - Level: ${buyerRole.level}`)
    console.log(`   - System Role: ${buyerRole.isSystem}`)
    console.log(`   - Permissions: ${buyerRole.permissions.length}`)
    console.log()

    // Step 2: Check if any users have the buyer role
    console.log('2️⃣  Checking users with BUYER role...')
    const usersWithBuyerRole = await prisma.user.count({
      where: { roleId: buyerRole.id },
    })

    console.log(`✅ Found ${usersWithBuyerRole} users with BUYER role`)
    console.log()

    // Step 3: Verify recent user registrations have roles
    console.log('3️⃣  Checking recent user registrations...')
    const recentUsers = await prisma.user.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        roleId: true,
        role: {
          select: {
            name: true,
          },
        },
        createdAt: true,
      },
    })

    if (recentUsers.length === 0) {
      console.log('ℹ️  No users found in database')
    } else {
      console.log('✅ Recent users (latest 5):')
      recentUsers.forEach((user, index) => {
        console.log(`   ${index + 1}. ${user.email}`)
        console.log(`      - Role: ${user.role.name}`)
        console.log(`      - Created: ${user.createdAt.toISOString()}`)
      })
    }
    console.log()

    // Step 4: Check for users without roles (should be zero)
    console.log('4️⃣  Checking for users without roles...')
    // Note: roleId is now required (NOT NULL), so this check is for data integrity
    const usersWithoutRole = await prisma.user.count({
      where: {
        roleId: '',
      },
    })

    if (usersWithoutRole > 0) {
      console.log(`⚠️  WARNING: Found ${usersWithoutRole} users without roles`)
      console.log('   These users may have been created before role assignment was implemented')
    } else {
      console.log('✅ All users have assigned roles')
    }
    console.log()

    // Step 5: Verify role assignment code is in place
    console.log('5️⃣  Verifying code implementation...')

    const registerFile = fs.readFileSync(
      path.join(__dirname, '../src/app/api/auth/register/route.ts'),
      'utf-8'
    )

    const authFile = fs.readFileSync(
      path.join(__dirname, '../src/auth.ts'),
      'utf-8'
    )

    const registerHasRoleAssignment = registerFile.includes('roleId: buyerRole.id')
    const authHasRoleAssignment = authFile.includes('roleId: buyerRole.id')

    if (registerHasRoleAssignment && authHasRoleAssignment) {
      console.log('✅ Role assignment code found in both files:')
      console.log('   - /src/app/api/auth/register/route.ts')
      console.log('   - /src/auth.ts')
    } else {
      console.log('❌ Role assignment code missing:')
      if (!registerHasRoleAssignment) {
        console.log('   - Missing in /src/app/api/auth/register/route.ts')
      }
      if (!authHasRoleAssignment) {
        console.log('   - Missing in /src/auth.ts')
      }
    }
    console.log()

    // Step 6: Summary
    console.log('📊 VERIFICATION SUMMARY')
    console.log('━'.repeat(50))
    console.log(`✅ BUYER role exists: Yes`)
    console.log(`✅ Users with BUYER role: ${usersWithBuyerRole}`)
    console.log(`✅ Users without role: ${usersWithoutRole}`)
    console.log(`✅ Code implementation: ${registerHasRoleAssignment && authHasRoleAssignment ? 'Complete' : 'Incomplete'}`)
    console.log('━'.repeat(50))
    console.log()

    if (registerHasRoleAssignment && authHasRoleAssignment && buyerRole) {
      console.log('🎉 Default role assignment is properly implemented!')
      console.log()
      console.log('Next steps:')
      console.log('1. Test credential registration: POST /api/auth/register')
      console.log('2. Test OAuth registration: Sign in with Google')
      console.log('3. Verify new users have BUYER role in database')
    } else {
      console.log('⚠️  Implementation incomplete. Please review the changes.')
    }

  } catch (error) {
    console.error('❌ Error during verification:', error)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

// Run verification
verifyRoleAssignment()
