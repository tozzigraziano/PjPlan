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

// Chiavi di sezione (resource_key di role_permissions) usate dai middleware sugli endpoint
export const SECTION = {
  users: 'users',
  permissions: 'permissions',
  resourceTypes: 'resource_types',
  resources: 'resources',
  absences: 'absences',
  permits: 'permits',
  travelBlocks: 'travel_blocks',
  leaveRequests: 'leave_requests',
  clients: 'clients',
  plants: 'plants',
  holidays: 'holidays',
  projects: 'projects',
  revisions: 'revisions',
  milestones: 'milestones',
  tasks: 'tasks',
  allocationSlots: 'allocation_slots',
  timeLogs: 'time_logs',
  templates: 'templates',
  interventions: 'interventions',
  issues: 'issues',
  attachments: 'attachments',
  meetings: 'meetings',
  offers: 'offers',
  projectUpdates: 'project_updates',
  taskComments: 'task_comments',
  notifications: 'notifications',
  settings: 'settings',
  importExport: 'import_export',
  // Lettura/gestione delle segnalazioni di bug (l'invio è consentito a ogni utente autenticato)
  bugReports: 'bug_reports',
} as const;

/** data_scope che limita le righe ai dati della risorsa collegata all'utente (users.resource_id). */
export const OWN_SCOPE = 'own';

const RESOURCE_TYPE_PREFIX = 'resource_type:';

/** Chiave di permesso di un tipo risorsa: basata sull'id, quindi stabile anche se il nome cambia. */
export function resourceTypeKey(id: number): string {
  return `${RESOURCE_TYPE_PREFIX}${id}`;
}
