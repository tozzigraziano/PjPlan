import { describe, expect, it } from 'vitest';
import { project, slot, task } from '../test/factories';
import {
  annotationTasks,
  buildReviewRows,
  filterReviewRows,
  NO_REVIEW_FILTERS,
  sortReviewRows,
  toggleSort,
  type ReviewSort,
} from './review';

const projects = [project({ id: 1, name: 'Alfa' }), project({ id: 2, name: 'Beta' })];
const tasks = [
  task({ id: 1, project_id: 1, name: 'Zeta', status: 'open', due_date: '2027-03-10', remaining_hours: 10, unallocated_hours: 0, planned_hours: 10, task_owner_id: 5 }),
  task({ id: 2, project_id: 1, name: 'alpha', status: 'in_progress', due_date: '2027-02-01', remaining_hours: 4, unallocated_hours: 4, planned_hours: 8, over_planned: true, excess_hours: 2, logged_hours: 10, completion_pct: 100, task_owner_id: 6 }),
  task({ id: 3, project_id: 2, name: 'Mid', status: 'completed', due_date: null, planned_hours: 5, completion_pct: 100 }),
  task({ id: 4, project_id: 2, name: 'Plain', status: 'open', due_date: '2027-03-20', remaining_hours: 3, unallocated_hours: 0, planned_hours: 3 }),
];
const rows = buildReviewRows(tasks, projects, [slot({ task_id: 4, start_date: '2027-03-10', end_date: '2027-03-25' })], '2027-03-05');

describe('task review rows', () => {
  it('computes the deadline status with the existing helper, using the end of the last slot', () => {
    const status = Object.fromEntries(rows.map((r) => [r.task.id, r.deadline]));
    expect(status).toEqual({ 1: 'on_track', 2: 'late', 3: 'closed', 4: 'at_risk' }); // il 4 ha lo slot oltre la scadenza
    expect(rows.find((r) => r.task.id === 4)?.lastSlotEnd).toBe('2027-03-25');
    expect(rows[0].project?.name).toBe('Alfa');
  });

  it('filters by project, status, owner, deadline status, excess and name', () => {
    const ids = (filters: Partial<typeof NO_REVIEW_FILTERS>) => filterReviewRows(rows, { ...NO_REVIEW_FILTERS, ...filters }).map((r) => r.task.id);
    expect(ids({ projectId: 2 })).toEqual([3, 4]);
    expect(ids({ status: 'open' })).toEqual([1, 4]);
    expect(ids({ ownerId: 6 })).toEqual([2]);
    expect(ids({ deadline: 'late' })).toEqual([2]);
    expect(ids({ overPlannedOnly: true })).toEqual([2]);
    expect(ids({ q: ' PLA' })).toEqual([4]);
    expect(ids({ projectId: 1, status: 'in_progress', q: 'alp' })).toEqual([2]);
  });

  it('sorts by any column in both directions, keeping tasks without due date last', () => {
    const order = (sort: ReviewSort) => sortReviewRows(rows, sort, (id) => (id === 5 ? 'zed@x' : id === 6 ? 'abe@x' : '')).map((r) => r.task.id);
    expect(order({ key: 'name', direction: 'asc' })).toEqual([2, 3, 4, 1]); // senza distinzione di maiuscole
    expect(order({ key: 'due', direction: 'asc' })).toEqual([2, 1, 4, 3]);
    expect(order({ key: 'due', direction: 'desc' })).toEqual([4, 1, 2, 3]);
    expect(order({ key: 'planned', direction: 'desc' })).toEqual([1, 2, 3, 4]);
    expect(order({ key: 'excess', direction: 'desc' })).toEqual([2, 1, 3, 4]);
    expect(order({ key: 'owner', direction: 'asc' })).toEqual([3, 4, 2, 1]);
    expect(order({ key: 'project', direction: 'desc' })).toEqual([3, 4, 1, 2]);
  });

  it('toggles the sort direction on the same column and resets on a new one', () => {
    expect(toggleSort({ key: 'name', direction: 'asc' }, 'name')).toEqual({ key: 'name', direction: 'desc' });
    expect(toggleSort({ key: 'name', direction: 'desc' }, 'due')).toEqual({ key: 'due', direction: 'asc' });
  });
});

describe('annotationTasks', () => {
  const list = [
    task({ id: 1, project_id: 1, name: 'B', annotation: 'Attendere il materiale' }),
    task({ id: 2, project_id: 1, name: 'A', annotation: '   ' }),
    task({ id: 3, project_id: 2, name: 'C', annotation: 'Verificare la quota', status: 'completed' }),
    task({ id: 4, project_id: 2, name: 'D', status: 'completed' }),
  ];

  it('lists tasks that have an annotation, optionally only for one project', () => {
    expect(annotationTasks(list, { projectId: null, mode: 'with', q: '' }).map((t) => t.id)).toEqual([1, 3]);
    expect(annotationTasks(list, { projectId: 2, mode: 'with', q: '' }).map((t) => t.id)).toEqual([3]);
  });

  it('lists still-open tasks without annotation ("need one") and all tasks', () => {
    expect(annotationTasks(list, { projectId: null, mode: 'without', q: '' }).map((t) => t.id)).toEqual([2]);
    expect(annotationTasks(list, { projectId: null, mode: 'all', q: '' })).toHaveLength(4);
  });

  it('searches in the task name and in the annotation text', () => {
    expect(annotationTasks(list, { projectId: null, mode: 'all', q: 'quota' }).map((t) => t.id)).toEqual([3]);
    expect(annotationTasks(list, { projectId: null, mode: 'all', q: 'a' }).map((t) => t.id)).toEqual([2, 1, 3]);
  });
});
