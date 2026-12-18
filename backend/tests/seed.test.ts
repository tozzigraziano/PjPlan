import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { DEFAULT_PERMISSIONS, seedDatabase } from '../prisma/seed';
import { verifyPassword } from '../src/lib/password';

const prisma = new PrismaClient();
const options = { adminEmail: 'Seed.Admin@Test.local', adminPassword: 'Seed-pass-123', bcryptCost: 12 };

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "refresh_tokens", "users", "role_permissions", "resources", "resource_types" RESTART IDENTITY CASCADE',
  );
});
afterAll(() => prisma.$disconnect());

describe('seed', () => {
  it('creates the admin and default permissions for the four roles', async () => {
    const result = await seedDatabase(prisma, options);
    expect(result.adminCreated).toBe(true);

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'seed.admin@test.local' } });
    expect(admin.role).toBe('admin');
    expect(admin.passwordHash.startsWith('$2b$12$')).toBe(true);
    expect(await verifyPassword(options.adminPassword, admin.passwordHash)).toBe(true);

    const roles = await prisma.rolePermission.groupBy({ by: ['role'], _count: true });
    expect(roles.map((r) => r.role).sort()).toEqual(['admin', 'department_manager', 'project_manager', 'resource']);
    const sections = Object.keys(DEFAULT_PERMISSIONS.admin).length;
    expect(roles.every((r) => r._count === sections)).toBe(true);

    const adminUsers = await prisma.rolePermission.findUniqueOrThrow({
      where: { role_resourceKey: { role: 'admin', resourceKey: 'users' } },
    });
    expect(adminUsers).toMatchObject({ canRead: true, canCreate: true, canUpdate: true, canDelete: true, canApprove: true, canExport: true });
    const resourceUsers = await prisma.rolePermission.findUniqueOrThrow({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'users' } },
    });
    expect(resourceUsers.canRead).toBe(false);
  });

  it('is idempotent and does not overwrite the admin password or customized permissions', async () => {
    await seedDatabase(prisma, options);
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'projects' } },
      data: { canDelete: true },
    });
    const before = await prisma.user.findUniqueOrThrow({ where: { email: 'seed.admin@test.local' } });

    const second = await seedDatabase(prisma, { ...options, adminPassword: 'Different-pass-1' });
    expect(second).toEqual({ adminCreated: false, permissionsCreated: 0, taskLinksMigrated: 0, revisionsClosed: 0 });

    expect(await prisma.user.count()).toBe(1);
    const after = await prisma.user.findUniqueOrThrow({ where: { email: 'seed.admin@test.local' } });
    expect(after.passwordHash).toBe(before.passwordHash);
    const customized = await prisma.rolePermission.findUniqueOrThrow({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'projects' } },
    });
    expect(customized.canDelete).toBe(true);
    expect(await prisma.rolePermission.count()).toBe(Object.keys(DEFAULT_PERMISSIONS.admin).length * 4);
  });
});
