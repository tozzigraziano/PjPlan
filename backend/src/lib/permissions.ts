import { UserRole } from '@prisma/client';

export const ROLES = Object.values(UserRole);

export const ACTIONS = ['read', 'create', 'update', 'delete', 'approve', 'export'] as const;
export type PermissionAction = (typeof ACTIONS)[number];

export const ACTION_COLUMN = {
  read: 'canRead',
  create: 'canCreate',
  update: 'canUpdate',
  delete: 'canDelete',
  approve: 'canApprove',
  export: 'canExport',
} as const satisfies Record<PermissionAction, string>;

// Chiavi di sezione usate dai middleware sugli endpoint della Fase 2
export const SECTION = {
  users: 'users',
  permissions: 'permissions',
  resourceTypes: 'resource_types',
} as const;

const RESOURCE_TYPE_PREFIX = 'resource_type:';

/** Chiave di permesso di un tipo risorsa: basata sull'id, quindi stabile anche se il nome cambia. */
export function resourceTypeKey(id: number): string {
  return `${RESOURCE_TYPE_PREFIX}${id}`;
}
