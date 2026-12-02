import type { ResourceType, RolePermission, User } from '@prisma/client';
import { resourceTypeKey } from './permissions';

// L'API espone i nomi snake_case della specifica (sezione 7); password_hash non viene mai serializzato.
export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    resource_id: user.resourceId,
    is_active: user.isActive,
    failed_attempts: user.failedAttempts,
    locked_until: user.lockedUntil,
    last_login: user.lastLogin,
    created_at: user.createdAt,
    updated_at: user.updatedAt,
  };
}

export function serializeResourceType(type: ResourceType) {
  return {
    id: type.id,
    name: type.name,
    color: type.color,
    description: type.description,
    permission_key: resourceTypeKey(type.id),
    created_at: type.createdAt,
    updated_at: type.updatedAt,
  };
}

export type PermissionRow = Pick<
  RolePermission,
  'role' | 'resourceKey' | 'canRead' | 'canCreate' | 'canUpdate' | 'canDelete' | 'canApprove' | 'canExport' | 'dataScope'
>;

export function serializePermission(row: PermissionRow) {
  return {
    role: row.role,
    resource_key: row.resourceKey,
    can_read: row.canRead,
    can_create: row.canCreate,
    can_update: row.canUpdate,
    can_delete: row.canDelete,
    can_approve: row.canApprove,
    can_export: row.canExport,
    data_scope: row.dataScope,
  };
}
