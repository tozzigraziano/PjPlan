import { Router, type Request, type Response } from 'express';
import { Prisma, type PrismaClient, type UserRole } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { conflict } from '../lib/errors';
import { ROLES, SECTION, resourceTypeKey } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializePermission, type PermissionRow } from '../lib/serializers';
import { createAuthMiddleware } from '../middleware/auth';

const entrySchema = z.strictObject({
  role: z.enum(ROLES as [UserRole, ...UserRole[]]),
  resource_key: z.string().trim().min(1).max(100),
  can_read: z.boolean().optional(),
  can_create: z.boolean().optional(),
  can_update: z.boolean().optional(),
  can_delete: z.boolean().optional(),
  can_approve: z.boolean().optional(),
  can_export: z.boolean().optional(),
  data_scope: z.string().trim().min(1).max(100).nullable().optional(),
});

const updateSchema = z.strictObject({
  permissions: z.array(entrySchema).min(1).max(2000),
});

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Matrice completa ruolo x sezione. Oltre alle righe presenti in role_permissions include
 * (con tutti i permessi a false) le chiavi dei tipi risorsa esistenti per i ruoli che ne sono privi.
 */
async function loadMatrix(db: Db) {
  const [rows, types] = await Promise.all([
    db.rolePermission.findMany(),
    db.resourceType.findMany({ select: { id: true } }),
  ]);

  const byKey = new Map<string, Map<UserRole, PermissionRow>>();
  const ensureKey = (key: string) => {
    if (!byKey.has(key)) byKey.set(key, new Map());
    return byKey.get(key)!;
  };
  for (const row of rows) ensureKey(row.resourceKey).set(row.role, row);
  for (const type of types) ensureKey(resourceTypeKey(type.id));

  const matrix: ReturnType<typeof serializePermission>[] = [];
  for (const key of [...byKey.keys()].sort()) {
    const perRole = byKey.get(key)!;
    for (const role of ROLES) {
      matrix.push(
        serializePermission(
          perRole.get(role) ?? {
            role,
            resourceKey: key,
            canRead: false,
            canCreate: false,
            canUpdate: false,
            canDelete: false,
            canApprove: false,
            canExport: false,
            dataScope: null,
          },
        ),
      );
    }
  }
  return { matrix, knownKeys: new Set(byKey.keys()) };
}

export function createPermissionsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.permissions, 'read'), async (_req: Request, res: Response) => {
    const { matrix } = await loadMatrix(prisma);
    sendOk(res, matrix);
  });

  router.put('/', requirePermission(SECTION.permissions, 'update'), async (req: Request, res: Response) => {
    const { permissions } = updateSchema.parse(req.body);

    const matrix = await prisma.$transaction(async (tx) => {
      const { knownKeys } = await loadMatrix(tx);
      for (const entry of permissions) {
        if (!knownKeys.has(entry.resource_key)) {
          throw conflict(`Unknown resource_key "${entry.resource_key}"`, 'UNKNOWN_RESOURCE_KEY');
        }
      }

      for (const entry of permissions) {
        const flags = {
          canRead: entry.can_read,
          canCreate: entry.can_create,
          canUpdate: entry.can_update,
          canDelete: entry.can_delete,
          canApprove: entry.can_approve,
          canExport: entry.can_export,
          dataScope: entry.data_scope,
        };
        await tx.rolePermission.upsert({
          where: { role_resourceKey: { role: entry.role, resourceKey: entry.resource_key } },
          create: { role: entry.role, resourceKey: entry.resource_key, ...flags },
          update: flags,
        });
      }

      // Evita che l'admin si tolga l'accesso alla gestione dei permessi (nessun altro modo di ripristinarlo)
      const adminOnPermissions = await tx.rolePermission.findUnique({
        where: { role_resourceKey: { role: 'admin', resourceKey: SECTION.permissions } },
      });
      if (!adminOnPermissions?.canRead || !adminOnPermissions.canUpdate) {
        throw conflict(
          'The admin role must keep read and update access to "permissions"',
          'ADMIN_LOCKOUT_PREVENTED',
        );
      }
      return (await loadMatrix(tx)).matrix;
    });

    sendOk(res, matrix);
  });

  return router;
}
