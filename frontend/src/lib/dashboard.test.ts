import { beforeEach, describe, expect, it } from 'vitest';
import { project, task } from '../test/factories';
import {
  filterProjects,
  filterTasks,
  hoursTotals,
  overPlannedTasks,
  projectStatusCounts,
  sortTasks,
  tasksByStatus,
  upcomingDeadlines,
} from './dashboard';
import {
  defaultLayout,
  layoutKey,
  loadLayout,
  moveWidget,
  normalizeLayout,
  saveLayout,
  toggleWidget,
  visibleWidgets,
  WIDGET_IDS,
  type WidgetId,
} from './dashboardLayout';

const projects = [
  project({ id: 1, client_id: 10, status: 'open' }),
  project({ id: 2, client_id: 10, status: 'closed' }),
  project({ id: 3, client_id: 20, status: 'open' }),
];

describe('dashboard KPI aggregations', () => {
  const tasks = [
    task({ id: 1, project_id: 1, planned_hours: 10, logged_hours: 4, remaining_hours: 6, status: 'in_progress', due_date: '2027-03-10' }),
    task({ id: 2, project_id: 1, planned_hours: 8, logged_hours: 12, remaining_hours: 0, over_planned: true, excess_hours: 4, status: 'open', due_date: '2027-03-01' }),
    task({ id: 3, project_id: 2, planned_hours: 5, logged_hours: 5, remaining_hours: 0, status: 'completed' }),
    task({ id: 4, project_id: 3, planned_hours: 2.5, logged_hours: 0, remaining_hours: 2.5, status: 'paused', due_date: '2027-04-30' }),
    task({ id: 5, project_id: 3, planned_hours: 3, logged_hours: 4, remaining_hours: 0, over_planned: true, excess_hours: 1, status: 'completed' }),
  ];

  it('counts open and closed projects', () => {
    expect(projectStatusCounts(projects)).toEqual({ open: 2, closed: 1 });
  });

  it('filters projects and tasks by project and client', () => {
    expect(filterProjects(projects, { projectId: null, clientId: 10 }).map((p) => p.id)).toEqual([1, 2]);
    expect(filterProjects(projects, { projectId: 3, clientId: 10 })).toEqual([]);
    expect(filterTasks(tasks, projects, { projectId: null, clientId: 20 }).map((t) => t.id)).toEqual([4, 5]);
    expect(filterTasks(tasks, projects, { projectId: 1, clientId: null }).map((t) => t.id)).toEqual([1, 2]);
  });

  it('sums planned, logged and remaining hours', () => {
    expect(hoursTotals(tasks)).toEqual({ planned: 28.5, logged: 25, remaining: 8.5 });
    expect(hoursTotals([])).toEqual({ planned: 0, logged: 0, remaining: 0 });
  });

  it('counts tasks for every status, including empty ones', () => {
    expect(tasksByStatus(tasks)).toEqual({ open: 1, in_progress: 1, completed: 2, paused: 1, cancelled: 0 });
  });

  it('flags only still-open tasks that exceed the planned hours', () => {
    expect(overPlannedTasks(tasks).map((t) => t.id)).toEqual([2]);
  });

  it('lists upcoming deadlines including overdue ones, only with remaining hours', () => {
    const result = upcomingDeadlines(tasks, '2027-03-05', 14);
    // il task 2 è scaduto ma non ha ore residue → escluso; il 4 è oltre i 14 giorni
    expect(result.map((r) => r.task.id)).toEqual([1]);
    expect(result[0]).toMatchObject({ daysLeft: 5, overdue: false });
    const withOverdue = upcomingDeadlines([task({ id: 9, due_date: '2027-03-01', remaining_hours: 3 })], '2027-03-05', 7);
    expect(withOverdue[0]).toMatchObject({ daysLeft: -4, overdue: true });
  });

  it('sorts tasks by due date (undated last), name, remaining and excess', () => {
    const list = [
      task({ id: 1, name: 'b', due_date: null, remaining_hours: 1, excess_hours: 0 }),
      task({ id: 2, name: 'a', due_date: '2027-05-01', remaining_hours: 9, excess_hours: 3 }),
      task({ id: 3, name: 'c', due_date: '2027-04-01', remaining_hours: 5, excess_hours: 7 }),
    ];
    expect(sortTasks(list, 'due').map((t) => t.id)).toEqual([3, 2, 1]);
    expect(sortTasks(list, 'name').map((t) => t.id)).toEqual([2, 1, 3]);
    expect(sortTasks(list, 'remaining').map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortTasks(list, 'excess').map((t) => t.id)).toEqual([3, 2, 1]);
  });
});

describe('dashboard layout persistence', () => {
  const all = new Set<WidgetId>(WIDGET_IDS);
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      data,
    };
  };
  let storage: ReturnType<typeof memory>;
  beforeEach(() => {
    storage = memory();
  });

  it('starts with every widget visible in the default order', () => {
    const layout = defaultLayout();
    expect(layout.widgets.map((w) => w.id)).toEqual([...WIDGET_IDS]);
    expect(layout.widgets.every((w) => w.visible)).toBe(true);
    expect(visibleWidgets(layout, all)).toEqual([...WIDGET_IDS]);
  });

  it('hides and reorders widgets, and round-trips them per user through storage', () => {
    let layout = toggleWidget(defaultLayout(), 'hours', false);
    layout = moveWidget(layout, 'alerts', -1, all);
    layout = { ...layout, filters: { projectId: 4, clientId: null }, sort: 'name' };
    saveLayout(7, layout, storage);
    expect(storage.data.has(layoutKey(7))).toBe(true);

    const restored = loadLayout(7, storage);
    expect(restored).toEqual(layout);
    expect(visibleWidgets(restored, all)).not.toContain('hours');
    expect(restored.widgets.findIndex((w) => w.id === 'alerts')).toBe(WIDGET_IDS.length - 2);
    // un altro utente non eredita il layout
    expect(loadLayout(8, storage)).toEqual(defaultLayout());
  });

  it('moves over widgets the user cannot see without a silent no-op, and stops at the edges', () => {
    const available = new Set<WidgetId>(['projects', 'deadlines']);
    const moved = moveWidget(defaultLayout(), 'deadlines', -1, available);
    expect(visibleWidgets(moved, available)).toEqual(['deadlines', 'projects']);
    expect(moveWidget(moved, 'deadlines', -1, available)).toBe(moved);
  });

  it('recovers from corrupted, foreign-version or partial storage content', () => {
    storage.setItem(layoutKey(1), '{not json');
    expect(loadLayout(1, storage)).toEqual(defaultLayout());
    expect(normalizeLayout({ version: 99, widgets: [] })).toEqual(defaultLayout());

    const partial = normalizeLayout({
      version: 1,
      widgets: [{ id: 'alerts', visible: false }, { id: 'unknown', visible: true }, { id: 'alerts', visible: true }, { id: 'hours' }],
      filters: { projectId: -3, clientId: 5 },
      sort: 'bogus',
    });
    expect(partial.widgets.slice(0, 2)).toEqual([{ id: 'alerts', visible: false }, { id: 'hours', visible: true }]);
    expect(partial.widgets).toHaveLength(WIDGET_IDS.length);
    expect(partial.filters).toEqual({ projectId: null, clientId: 5 });
    expect(partial.sort).toBe('due');
  });
});
