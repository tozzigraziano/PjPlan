import type { PermissionAction, PermissionRow, User } from '../api/types';
import type { MessageKey } from '../i18n';

/** Chiavi di sezione (resource_key di role_permissions) usate dal backend. */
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
  bugReports: 'bug_reports',
} as const;

export const OWN_SCOPE = 'own';
export const RESOURCE_TYPE_PREFIX = 'resource_type:';

export type PermissionMap = Record<string, PermissionRow>;

const ACTION_FIELD: Record<PermissionAction, keyof PermissionRow> = {
  read: 'can_read',
  create: 'can_create',
  update: 'can_update',
  delete: 'can_delete',
  approve: 'can_approve',
  export: 'can_export',
};

export function toPermissionMap(rows: PermissionRow[]): PermissionMap {
  return Object.fromEntries(rows.map((row) => [row.resource_key, row]));
}

/** Una chiave assente equivale a nessun permesso (come nel backend). */
export function hasPermission(map: PermissionMap, key: string, action: PermissionAction): boolean {
  return map[key]?.[ACTION_FIELD[action]] === true;
}

export function isOwnScope(map: PermissionMap, key: string): boolean {
  return map[key]?.data_scope === OWN_SCOPE;
}

export interface Requirement {
  key: string;
  action: PermissionAction;
}

export interface MenuItem {
  id: string;
  to: string;
  labelKey: MessageKey;
  icon: string;
  group: 'main' | 'views' | 'registry' | 'admin';
  /** Tutti i requisiti devono essere soddisfatti. */
  requires: Requirement[];
  /** Se presente, ne basta uno (in aggiunta a `requires`). */
  requiresAny?: Requirement[];
  /** Voce visibile solo agli utenti collegati a una risorsa (users.resource_id). */
  requiresLinkedResource?: boolean;
}

const read = (key: string): Requirement => ({ key, action: 'read' });

export const MENU: MenuItem[] = [
  {
    id: 'dashboard',
    to: '/dashboard',
    labelKey: 'nav.dashboard',
    icon: 'grid',
    group: 'main',
    requires: [read(SECTION.projects), read(SECTION.tasks)],
  },
  {
    id: 'my',
    to: '/my',
    labelKey: 'nav.my',
    icon: 'user-check',
    group: 'main',
    requires: [read(SECTION.tasks), read(SECTION.allocationSlots)],
    requiresLinkedResource: true,
  },
  {
    id: 'planning',
    to: '/planning',
    labelKey: 'nav.planning',
    icon: 'calendar',
    group: 'main',
    requires: [read(SECTION.allocationSlots), read(SECTION.resources), read(SECTION.projects), read(SECTION.tasks)],
  },
  { id: 'projects', to: '/projects', labelKey: 'nav.projects', icon: 'folder', group: 'main', requires: [read(SECTION.projects)] },
  // Viste avanzate (spec §9): ognuna richiede la lettura delle sezioni di cui legge i dati
  { id: 'gantt', to: '/gantt', labelKey: 'nav.gantt', icon: 'gantt', group: 'views', requires: [read(SECTION.projects), read(SECTION.tasks)] },
  { id: 'kanban', to: '/kanban', labelKey: 'nav.kanban', icon: 'columns', group: 'views', requires: [read(SECTION.projects), read(SECTION.tasks)] },
  {
    id: 'resource-load',
    to: '/resource-load',
    labelKey: 'nav.resourceLoad',
    icon: 'activity',
    group: 'views',
    requires: [read(SECTION.resources), read(SECTION.allocationSlots), read(SECTION.projects), read(SECTION.tasks)],
  },
  { id: 'calendar', to: '/calendar', labelKey: 'nav.calendar', icon: 'calendar-check', group: 'views', requires: [read(SECTION.projects), read(SECTION.tasks)] },
  { id: 'alerts', to: '/alerts', labelKey: 'nav.alerts', icon: 'bell', group: 'views', requires: [read(SECTION.tasks), read(SECTION.allocationSlots)] },
  { id: 'review', to: '/review', labelKey: 'nav.review', icon: 'clipboard-check', group: 'views', requires: [read(SECTION.projects), read(SECTION.tasks)] },
  { id: 'annotations', to: '/annotations', labelKey: 'nav.annotations', icon: 'message-square', group: 'views', requires: [read(SECTION.projects), read(SECTION.tasks)] },
  { id: 'map', to: '/map', labelKey: 'nav.map', icon: 'map-pin', group: 'views', requires: [read(SECTION.clients), read(SECTION.projects), read(SECTION.tasks)] },
  { id: 'clients', to: '/clients', labelKey: 'nav.clients', icon: 'building', group: 'registry', requires: [read(SECTION.clients)] },
  { id: 'resources', to: '/resources', labelKey: 'nav.resources', icon: 'users', group: 'registry', requires: [read(SECTION.resources)] },
  {
    id: 'leave',
    to: '/leave-requests',
    labelKey: 'nav.leaveRequests',
    icon: 'plane',
    group: 'registry',
    requires: [read(SECTION.leaveRequests)],
  },
  { id: 'holidays', to: '/holidays', labelKey: 'nav.holidays', icon: 'star', group: 'registry', requires: [read(SECTION.holidays)] },
  { id: 'templates', to: '/templates', labelKey: 'nav.templates', icon: 'copy', group: 'registry', requires: [read(SECTION.templates)] },
  { id: 'users', to: '/admin/users', labelKey: 'nav.users', icon: 'user-cog', group: 'admin', requires: [read(SECTION.users)] },
  {
    id: 'permissions',
    to: '/admin/permissions',
    labelKey: 'nav.permissions',
    icon: 'shield',
    group: 'admin',
    requires: [read(SECTION.permissions)],
  },
  {
    id: 'resource-types',
    to: '/admin/resource-types',
    labelKey: 'nav.resourceTypes',
    icon: 'tag',
    group: 'admin',
    requires: [read(SECTION.resourceTypes)],
  },
  {
    id: 'settings',
    to: '/admin/settings',
    labelKey: 'nav.settings',
    icon: 'sliders',
    group: 'admin',
    requires: [read(SECTION.settings)],
  },
  {
    id: 'data',
    to: '/admin/data',
    labelKey: 'nav.data',
    icon: 'download',
    group: 'admin',
    requires: [],
    requiresAny: [
      { key: SECTION.importExport, action: 'export' },
      { key: SECTION.importExport, action: 'create' },
    ],
  },
  {
    id: 'bug-reports',
    to: '/admin/bug-reports',
    labelKey: 'nav.bugReports',
    icon: 'bug',
    group: 'admin',
    requires: [read(SECTION.bugReports)],
  },
];

export function filterMenu(
  items: readonly MenuItem[],
  permissions: PermissionMap,
  user: Pick<User, 'resource_id'> | null,
): MenuItem[] {
  return items.filter(
    (item) =>
      item.requires.every((req) => hasPermission(permissions, req.key, req.action)) &&
      (!item.requiresAny || item.requiresAny.some((req) => hasPermission(permissions, req.key, req.action))) &&
      (!item.requiresLinkedResource || user?.resource_id != null),
  );
}

/** Pagina iniziale: vista dedicata per il ruolo resource, altrimenti la Dashboard, Progetti o la prima voce disponibile. */
export function landingPath(items: readonly MenuItem[], user: Pick<User, 'role'> | null): string {
  if (user?.role === 'resource' && items.some((item) => item.id === 'my')) return '/my';
  if (items.some((item) => item.id === 'dashboard')) return '/dashboard';
  if (items.some((item) => item.id === 'projects')) return '/projects';
  return items[0]?.to ?? '/no-access';
}
