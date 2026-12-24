import { PrismaClient, Role, Permission } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

// Environment variables with defaults
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@freebay.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || generateSecurePassword();
const ADMIN_NAME = process.env.ADMIN_NAME || 'Default Admin';

/**
 * Generate a cryptographically secure password
 */
function generateSecurePassword(): string {
  const length = 16;
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let password = '';
  const randomValues = crypto.randomBytes(length);

  for (let i = 0; i < length; i++) {
    password += charset[randomValues[i] % charset.length];
  }

  return password;
}

/**
 * Role definitions with hierarchical levels
 */
const ROLES = [
  {
    name: 'BUYER',
    description: 'Basic user role for browsing and purchasing items',
    level: 10,
    isSystem: true,
  },
  {
    name: 'SELLER',
    description: 'Elevated role for users who can create and manage listings',
    level: 50,
    isSystem: true,
  },
  {
    name: 'ADMIN',
    description: 'Administrator role with full system access',
    level: 100,
    isSystem: true,
  },
];

/**
 * Permission definitions organized by category
 */
const PERMISSIONS = [
  // Listing Permissions (5)
  {
    name: 'CREATE_LISTING',
    description: 'Create new item listings',
    resource: 'LISTING',
    action: 'CREATE',
  },
  {
    name: 'EDIT_OWN_LISTING',
    description: 'Edit own item listings',
    resource: 'LISTING',
    action: 'UPDATE_OWN',
  },
  {
    name: 'DELETE_OWN_LISTING',
    description: 'Delete own item listings',
    resource: 'LISTING',
    action: 'DELETE_OWN',
  },
  {
    name: 'DELETE_ANY_LISTING',
    description: 'Delete any item listing',
    resource: 'LISTING',
    action: 'DELETE_ANY',
  },
  {
    name: 'VIEW_ANY_LISTING',
    description: 'View all item listings including drafts',
    resource: 'LISTING',
    action: 'READ_ANY',
  },

  // Bidding Permissions (4)
  {
    name: 'PLACE_BID',
    description: 'Place bids on auction items',
    resource: 'BID',
    action: 'CREATE',
  },
  {
    name: 'PURCHASE_ITEM',
    description: 'Purchase items with Buy It Now',
    resource: 'PURCHASE',
    action: 'CREATE',
  },
  {
    name: 'VIEW_OWN_PURCHASES',
    description: 'View own purchase history',
    resource: 'PURCHASE',
    action: 'READ_OWN',
  },
  {
    name: 'VIEW_OWN_BIDS',
    description: 'View own bid history',
    resource: 'BID',
    action: 'READ_OWN',
  },

  // User Permissions (4)
  {
    name: 'EDIT_OWN_PROFILE',
    description: 'Edit own user profile',
    resource: 'USER',
    action: 'UPDATE_OWN',
  },
  {
    name: 'VIEW_OWN_PROFILE',
    description: 'View own user profile',
    resource: 'USER',
    action: 'READ_OWN',
  },
  {
    name: 'MANAGE_USERS',
    description: 'Manage all user accounts',
    resource: 'USER',
    action: 'MANAGE',
  },
  {
    name: 'VIEW_ANY_USER',
    description: 'View any user profile',
    resource: 'USER',
    action: 'READ_ANY',
  },

  // System Permissions (2)
  {
    name: 'MANAGE_ROLES',
    description: 'Manage roles and permissions',
    resource: 'SYSTEM',
    action: 'MANAGE_ROLES',
  },
  {
    name: 'VIEW_SYSTEM_METRICS',
    description: 'View system metrics and analytics',
    resource: 'SYSTEM',
    action: 'READ_METRICS',
  },
];

/**
 * Role-Permission mappings
 */
const ROLE_PERMISSIONS: Record<string, string[]> = {
  BUYER: [
    'PLACE_BID',
    'PURCHASE_ITEM',
    'VIEW_OWN_PURCHASES',
    'VIEW_OWN_BIDS',
    'EDIT_OWN_PROFILE',
    'VIEW_OWN_PROFILE',
  ],
  SELLER: [
    // Inherits all BUYER permissions
    'PLACE_BID',
    'PURCHASE_ITEM',
    'VIEW_OWN_PURCHASES',
    'VIEW_OWN_BIDS',
    'EDIT_OWN_PROFILE',
    'VIEW_OWN_PROFILE',
    // Plus SELLER-specific permissions
    'CREATE_LISTING',
    'EDIT_OWN_LISTING',
    'DELETE_OWN_LISTING',
  ],
  ADMIN: [
    // All permissions
    'CREATE_LISTING',
    'EDIT_OWN_LISTING',
    'DELETE_OWN_LISTING',
    'DELETE_ANY_LISTING',
    'VIEW_ANY_LISTING',
    'PLACE_BID',
    'PURCHASE_ITEM',
    'VIEW_OWN_PURCHASES',
    'VIEW_OWN_BIDS',
    'EDIT_OWN_PROFILE',
    'VIEW_OWN_PROFILE',
    'MANAGE_USERS',
    'VIEW_ANY_USER',
    'MANAGE_ROLES',
    'VIEW_SYSTEM_METRICS',
  ],
};

/**
 * Main seeding function
 */
async function main() {
  console.log('🌱 Starting database seeding...\n');

  try {
    // ============================================================
    // 1. Seed Roles
    // ============================================================
    console.log('📋 Seeding roles...');
    const roleRecords = new Map<string, Role>();

    for (const roleData of ROLES) {
      const existingRole = await prisma.role.findUnique({
        where: { name: roleData.name },
      });

      if (existingRole) {
        console.log(`  ✓ Role "${roleData.name}" already exists (level: ${existingRole.level})`);
        roleRecords.set(roleData.name, existingRole);
      } else {
        const role = await prisma.role.create({
          data: roleData,
        });
        console.log(`  ✅ Created role "${roleData.name}" (level: ${roleData.level})`);
        roleRecords.set(roleData.name, role);
      }
    }

    // ============================================================
    // 2. Seed Permissions
    // ============================================================
    console.log('\n🔐 Seeding permissions...');
    const permissionRecords = new Map<string, Permission>();

    for (const permData of PERMISSIONS) {
      const existingPermission = await prisma.permission.findUnique({
        where: { name: permData.name },
      });

      if (existingPermission) {
        console.log(`  ✓ Permission "${permData.name}" already exists`);
        permissionRecords.set(permData.name, existingPermission);
      } else {
        const permission = await prisma.permission.create({
          data: permData,
        });
        console.log(`  ✅ Created permission "${permData.name}" (${permData.resource}.${permData.action})`);
        permissionRecords.set(permData.name, permission);
      }
    }

    // ============================================================
    // 3. Map Permissions to Roles
    // ============================================================
    console.log('\n🔗 Mapping permissions to roles...');

    for (const [roleName, permissionNames] of Object.entries(ROLE_PERMISSIONS)) {
      const role = roleRecords.get(roleName);
      if (!role) {
        console.warn(`  ⚠️  Role "${roleName}" not found, skipping permission mapping`);
        continue;
      }

      console.log(`\n  Mapping permissions for ${roleName}:`);
      let newMappings = 0;

      for (const permName of permissionNames) {
        const permission = permissionRecords.get(permName);
        if (!permission) {
          console.warn(`    ⚠️  Permission "${permName}" not found`);
          continue;
        }

        const existingMapping = await prisma.rolePermission.findUnique({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
        });

        if (!existingMapping) {
          await prisma.rolePermission.create({
            data: {
              roleId: role.id,
              permissionId: permission.id,
            },
          });
          newMappings++;
        }
      }

      if (newMappings > 0) {
        console.log(`    ✅ Added ${newMappings} new permission(s) to ${roleName}`);
      } else {
        console.log(`    ✓ All permissions already mapped for ${roleName}`);
      }
    }

    // ============================================================
    // 4. Create Default Admin User
    // ============================================================
    console.log('\n👤 Creating default admin user...');

    const existingAdmin = await prisma.user.findUnique({
      where: { email: ADMIN_EMAIL },
    });

    if (existingAdmin) {
      console.log(`  ✓ Admin user already exists: ${ADMIN_EMAIL}`);
      console.log(`  ℹ️  Current role: ${existingAdmin.roleId ? 'assigned' : 'none'}`);

      // Update role if not set or incorrect
      const adminRole = roleRecords.get('ADMIN');
      if (adminRole && existingAdmin.roleId !== adminRole.id) {
        await prisma.user.update({
          where: { id: existingAdmin.id },
          data: { roleId: adminRole.id },
        });
        console.log(`  ✅ Updated admin role to ADMIN`);
      }
    } else {
      const adminRole = roleRecords.get('ADMIN');
      if (!adminRole) {
        throw new Error('ADMIN role not found - cannot create admin user');
      }

      // Hash password with bcrypt (14 rounds for security)
      const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 14);

      const adminUser = await prisma.user.create({
        data: {
          email: ADMIN_EMAIL,
          name: ADMIN_NAME,
          password: hashedPassword,
          roleId: adminRole.id,
          emailVerified: new Date(), // Auto-verify admin email
        },
      });

      console.log(`  ✅ Created admin user:`);
      console.log(`     Email: ${adminUser.email}`);
      console.log(`     Name: ${adminUser.name}`);
      if (!process.env.ADMIN_PASSWORD) {
        console.log(`     Generated initial password (store securely, will not be shown again): ${ADMIN_PASSWORD}`);
      } else {
        console.log(`     Password configured from ADMIN_PASSWORD environment variable.`);
      }
    }

    // ============================================================
    // 5. Summary
    // ============================================================
    console.log('\n📊 Seeding Summary:');
    console.log('='.repeat(50));

    const roleCounts = await prisma.role.count();
    const permissionCounts = await prisma.permission.count();
    const mappingCounts = await prisma.rolePermission.count();
    const userCounts = await prisma.user.count();

    console.log(`Roles:              ${roleCounts}`);
    console.log(`Permissions:        ${permissionCounts}`);
    console.log(`Role Mappings:      ${mappingCounts}`);
    console.log(`Users:              ${userCounts}`);
    console.log('='.repeat(50));

    console.log('\n✨ Seeding completed successfully!');

    if (!process.env.ADMIN_PASSWORD) {
      console.log('\n⚠️  IMPORTANT: A secure password was generated for the admin user.');
      console.log('   Please save it somewhere safe or set ADMIN_PASSWORD environment variable.');
    }

  } catch (error) {
    console.error('\n❌ Seeding failed with error:');
    console.error(error);
    throw error;
  }
}

// Execute main function with proper error handling
main()
  .catch((error) => {
    console.error('Fatal error during seeding:', error);
    process.exit(1);
  })
  .finally(async () => {
    console.log('\n🔌 Disconnecting from database...');
    await prisma.$disconnect();
    console.log('✓ Database connection closed\n');
  });
