import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verify() {
  console.log('🔍 Verifying database seed...\n');

  try {
    // Check Roles
    console.log('📋 Roles:');
    const roles = await prisma.role.findMany({
      orderBy: { level: 'asc' },
      include: {
        _count: {
          select: { permissions: true },
        },
      },
    });

    roles.forEach((role) => {
      console.log(`  ${role.name} (level ${role.level}): ${role._count.permissions} permissions`);
    });

    // Check Permissions by Resource
    console.log('\n🔐 Permissions by Resource:');
    const permissions = await prisma.permission.findMany({
      orderBy: { resource: 'asc' },
    });

    const grouped = permissions.reduce((acc, perm) => {
      if (!acc[perm.resource]) acc[perm.resource] = [];
      acc[perm.resource].push(perm.name);
      return acc;
    }, {} as Record<string, string[]>);

    Object.entries(grouped).forEach(([resource, perms]) => {
      console.log(`  ${resource}: ${perms.length} permissions`);
      perms.forEach((p) => console.log(`    - ${p}`));
    });

    // Check Users
    console.log('\n👤 Users:');
    const users = await prisma.user.findMany({
      include: {
        role: true,
      },
    });

    users.forEach((user) => {
      console.log(`  ${user.email} - ${user.name} (${user.role?.name || 'NO ROLE'})`);
    });

    // Check Role-Permission Mappings
    console.log('\n🔗 Role-Permission Mappings:');
    for (const role of roles) {
      const rolePerms = await prisma.rolePermission.findMany({
        where: { roleId: role.id },
        include: { permission: true },
      });

      console.log(`\n  ${role.name}:`);
      rolePerms.forEach((rp) => {
        console.log(`    ✓ ${rp.permission.name}`);
      });
    }

    console.log('\n✅ Verification complete!\n');
  } catch (error) {
    console.error('❌ Verification failed:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

verify();
