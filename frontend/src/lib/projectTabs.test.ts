import { describe, expect, it } from 'vitest';
import type { PermissionRow, ProjectCounts } from '../api/types';
import { filterMenu, MENU, toPermissionMap } from './permissions';
import { resolveProjectTab, tabCount, visibleProjectTabs } from './projectTabs';

const row = (key: string, flags: Partial<Record<'read' | 'create' | 'export', boolean>>): PermissionRow => ({
  role: 'project_manager',
  resource_key: key,
  can_read: flags.read ?? false,
  can_create: flags.create ?? false,
  can_update: false,
  can_delete: false,
  can_approve: false,
  can_export: flags.export ?? false,
  data_scope: null,
});

describe('project tabs', () => {
  it('shows only the sections the role can read, and the report only with export permission', () => {
    const map = toPermissionMap([row('interventions', { read: true }), row('offers', { read: true }), row('projects', { read: true })]);
    expect(visibleProjectTabs(map).map((tab) => tab.id)).toEqual(['overview', 'interventions', 'offers']);
    const withExport = toPermissionMap([row('projects', { read: true, export: true })]);
    expect(visibleProjectTabs(withExport).map((tab) => tab.id)).toEqual(['overview', 'report']);
  });

  it('project comments need both task comments and tasks read access', () => {
    expect(visibleProjectTabs(toPermissionMap([row('task_comments', { read: true })])).map((tab) => tab.id)).toEqual(['overview']);
    expect(visibleProjectTabs(toPermissionMap([row('task_comments', { read: true }), row('tasks', { read: true })])).map((tab) => tab.id)).toContain('comments');
  });

  it('falls back to the overview for unknown or forbidden tabs', () => {
    const map = toPermissionMap([row('issues', { read: true })]);
    expect(resolveProjectTab('issues', map)).toBe('issues');
    expect(resolveProjectTab('offers', map)).toBe('overview');
    expect(resolveProjectTab('nonsense', map)).toBe('overview');
    expect(resolveProjectTab(undefined, map)).toBe('overview');
  });

  it('maps the counters to the tab badges, hiding unreadable or missing ones', () => {
    const counts: ProjectCounts = {
      open_tasks: 4,
      tasks: 9,
      interventions: 0,
      active_issues: 2,
      attachments: 7,
      meetings: null,
      offers: 1,
      updates: 3,
      comments: 5,
    };
    expect(tabCount('overview', counts)).toBe(4);
    expect(tabCount('interventions', counts)).toBe(0);
    expect(tabCount('issues', counts)).toBe(2);
    expect(tabCount('attachments', counts)).toBe(7);
    expect(tabCount('meetings', counts)).toBeNull();
    expect(tabCount('offers', counts)).toBe(1);
    expect(tabCount('updates', counts)).toBe(3);
    expect(tabCount('comments', counts)).toBe(5);
    expect(tabCount('report', counts)).toBeNull();
    expect(tabCount('overview', undefined)).toBeNull();
  });
});

describe('import/export menu entry', () => {
  it('appears with either export or create permission on import_export', () => {
    const ids = (flags: Parameters<typeof row>[1]) => filterMenu(MENU, toPermissionMap([row('import_export', flags)]), null).map((item) => item.id);
    expect(ids({ export: true })).toContain('data');
    expect(ids({ create: true })).toContain('data');
    expect(ids({ read: true })).not.toContain('data');
  });
});
