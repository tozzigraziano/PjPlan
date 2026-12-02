import { describe, expect, it } from 'vitest';
import type { PermissionRow, Role } from '../api/types';
import { filterMenu, hasPermission, isOwnScope, landingPath, MENU, toPermissionMap } from './permissions';

const row = (resource_key: string, flags: Partial<PermissionRow> = {}, role: Role = 'resource'): PermissionRow => ({
  role,
  resource_key,
  can_read: false,
  can_create: false,
  can_update: false,
  can_delete: false,
  can_approve: false,
  can_export: false,
  data_scope: null,
  ...flags,
});

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe('permissions', () => {
  it('checks actions and data scope; missing keys grant nothing', () => {
    const map = toPermissionMap([row('time_logs', { can_read: true, can_create: true, data_scope: 'own' })]);
    expect(hasPermission(map, 'time_logs', 'create')).toBe(true);
    expect(hasPermission(map, 'time_logs', 'delete')).toBe(false);
    expect(hasPermission(map, 'clients', 'read')).toBe(false);
    expect(isOwnScope(map, 'time_logs')).toBe(true);
  });

  it('filters the menu by read permissions (all requirements must be met)', () => {
    const resourceRole = toPermissionMap([
      row('projects', { can_read: true }),
      row('tasks', { can_read: true }),
      row('allocation_slots', { can_read: true }),
      row('resources', { can_read: true }),
      row('holidays', { can_read: true }),
      row('clients', { can_read: false, can_create: true }),
    ]);
    const items = filterMenu(MENU, resourceRole, { resource_id: 7 });
    expect(ids(items)).toEqual([
      'dashboard',
      'my',
      'planning',
      'projects',
      'gantt',
      'kanban',
      'resource-load',
      'calendar',
      'alerts',
      'review',
      'annotations',
      'resources',
      'holidays',
    ]);
    expect(ids(items)).not.toContain('clients');
    expect(ids(items)).not.toContain('map'); // la mappa richiede anche la lettura dei clienti
    expect(ids(items)).not.toContain('users');
  });

  it('gates every advanced view on the sections it reads', () => {
    const only = (...keys: string[]) => ids(filterMenu(MENU, toPermissionMap(keys.map((key) => row(key, { can_read: true }))), { resource_id: null }));
    expect(only('projects', 'tasks')).toEqual(['dashboard', 'projects', 'gantt', 'kanban', 'calendar', 'review', 'annotations']);
    expect(only('tasks', 'allocation_slots')).toEqual(['alerts']);
    expect(only('projects', 'tasks', 'clients')).toContain('map');
    expect(only('resources', 'allocation_slots', 'projects', 'tasks')).toContain('resource-load');
    expect(only('projects')).toEqual(['projects']);
  });

  it('hides "My assignments" for users not linked to a resource and reacts to new grants', () => {
    const map = toPermissionMap([row('tasks', { can_read: true }), row('allocation_slots', { can_read: true })]);
    expect(ids(filterMenu(MENU, map, { resource_id: null }))).toEqual(['alerts']);
    const granted = toPermissionMap([...Object.values(map), row('clients', { can_read: true })]);
    expect(ids(filterMenu(MENU, granted, { resource_id: 3 }))).toEqual(['my', 'alerts', 'clients']);
  });

  it('chooses the landing page by role and available sections', () => {
    const all = MENU;
    expect(landingPath(all, { role: 'resource' })).toBe('/my');
    expect(landingPath(all, { role: 'admin' })).toBe('/dashboard');
    expect(landingPath(MENU.filter((item) => item.id === 'projects'), { role: 'admin' })).toBe('/projects');
    expect(landingPath(MENU.filter((item) => item.id === 'holidays'), { role: 'admin' })).toBe('/holidays');
    expect(landingPath([], { role: 'admin' })).toBe('/no-access');
  });
});
