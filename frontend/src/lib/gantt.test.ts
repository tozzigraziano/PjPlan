import { describe, expect, it } from 'vitest';
import { slot, task } from '../test/factories';
import type { Revision } from '../api/types';
import { barFill, barLayout, buildGanttRows, columnOf, ganttFocusDate, ganttRange, taskSpan, visibleMilestones } from './gantt';

describe('taskSpan', () => {
  it('uses the task dates when both are present (swapping inconsistent ones)', () => {
    expect(taskSpan(task({ start_date: '2027-03-01', due_date: '2027-03-10' }), [])).toMatchObject({ kind: 'dates', start: '2027-03-01', end: '2027-03-10' });
    expect(taskSpan(task({ start_date: '2027-03-10', due_date: '2027-03-01' }), [])).toMatchObject({ start: '2027-03-01', end: '2027-03-10' });
  });

  it('derives the span from the slots when the task has no dates, keeping the slot range separately', () => {
    const slots = [slot({ start_date: '2027-03-08', end_date: '2027-03-12' }), slot({ id: 2, start_date: '2027-03-01', end_date: '2027-03-03' })];
    expect(taskSpan(task(), slots)).toEqual({ kind: 'slots', start: '2027-03-01', end: '2027-03-12', slotStart: '2027-03-01', slotEnd: '2027-03-12' });
    // con una sola data nota, l'intervallo si allarga fino a includerla
    expect(taskSpan(task({ due_date: '2027-03-20' }), slots)).toMatchObject({ kind: 'slots', start: '2027-03-01', end: '2027-03-20' });
  });

  it('handles tasks with a single date and undated tasks without a bar', () => {
    expect(taskSpan(task({ start_date: '2027-03-04' }), [])).toMatchObject({ kind: 'start_only', start: '2027-03-04', end: '2027-03-04' });
    expect(taskSpan(task({ due_date: '2027-03-09' }), [])).toMatchObject({ kind: 'due_only', start: '2027-03-09', end: '2027-03-09' });
    const undated = taskSpan(task(), []);
    expect(undated).toMatchObject({ kind: 'undated', start: null, end: null });
    expect(barLayout(undated, { start: '2027-03-01', end: '2027-03-31', days: 31 })).toBeNull();
  });
});

describe('ganttRange and positions', () => {
  it('covers all dates and today, aligned to whole weeks (Monday-Sunday) with padding', () => {
    const range = ganttRange(['2027-03-10', null, '2027-04-02'], '2027-03-15', 7);
    expect(range.start).toBe('2027-03-01'); // lunedì della settimana di 03-03
    expect(range.end).toBe('2027-04-11'); // domenica della settimana di 04-09
    expect(range.days).toBe(42);
  });

  it('keeps today visible when there are no dates and caps very long spans', () => {
    const empty = ganttRange([], '2027-03-17', 7);
    expect(empty.start <= '2027-03-17' && '2027-03-17' <= empty.end).toBe(true);
    const huge = ganttRange(['2020-01-01', '2035-01-01'], '2027-03-17', 7);
    expect(huge.days).toBeLessThan(1200);
    expect(huge.start <= '2027-03-17' && '2027-03-17' <= huge.end).toBe(true);
  });

  it('places bars on 1-based columns, clipping at the window edges', () => {
    const range = { start: '2027-03-01', end: '2027-03-31', days: 31 };
    expect(barLayout({ start: '2027-03-03', end: '2027-03-05' }, range)).toEqual({ column: 3, span: 3, clippedStart: false, clippedEnd: false });
    expect(barLayout({ start: '2027-02-20', end: '2027-03-02' }, range)).toMatchObject({ column: 1, span: 2, clippedStart: true });
    expect(barLayout({ start: '2027-05-01', end: '2027-05-02' }, range)).toBeNull();
    expect(columnOf('2027-03-10', range)).toBe(10);
    expect(columnOf('2027-04-10', range)).toBeNull();
    expect(visibleMilestones([{ id: 1, project_id: 1, name: 'a', date: '2027-03-31', notes: null, completed: false }, { id: 2, project_id: 1, name: 'b', date: '2027-04-01', notes: null, completed: false }], range)).toHaveLength(1);
  });

  it('opens on today when it falls within the content, otherwise on the start of the content', () => {
    expect(ganttFocusDate(['2027-03-01', '2027-03-20', null], '2027-03-10')).toBe('2027-03-10');
    expect(ganttFocusDate(['2027-03-01', '2027-03-20'], '2026-12-02')).toBe('2027-03-01');
    expect(ganttFocusDate(['2027-03-01', '2027-03-20'], '2027-06-01')).toBe('2027-03-01');
    expect(ganttFocusDate([null], '2027-06-01')).toBe('2027-06-01');
  });

  it('derives the progress overlay from the three-bar quantities, capped at 100%', () => {
    expect(barFill({ planned_hours: 10, allocated_hours: 5, logged_hours: 14, over_planned: true })).toEqual({ allocatedPct: 50, loggedPct: 100, excess: true });
    expect(barFill({ planned_hours: 0, allocated_hours: 0, logged_hours: 0, over_planned: false })).toEqual({ allocatedPct: 0, loggedPct: 0, excess: false });
  });
});

describe('buildGanttRows', () => {
  const revisions: Revision[] = [
    { id: 2, project_id: 1, code: 'B', title: null, notes: null, status: 'open' },
    { id: 1, project_id: 1, code: 'A', title: null, notes: null, status: 'open' },
    { id: 3, project_id: 1, code: 'C', title: null, notes: null, status: 'open' },
  ];
  const tasks = [
    task({ id: 10, revision_id: 2, start_date: '2027-03-01', due_date: '2027-03-05', sort_order: 1 }),
    task({ id: 11, revision_id: 1, start_date: '2027-02-01', due_date: '2027-02-10' }),
    task({ id: 12, revision_id: 2, sort_order: 0 }),
    task({ id: 13, revision_id: null, due_date: '2027-06-01' }),
  ];

  it('groups tasks by revision code, skips empty revisions and puts tasks without revision last', () => {
    const rows = buildGanttRows(revisions, tasks, new Map([[12, [slot({ task_id: 12, start_date: '2027-03-20', end_date: '2027-03-22' })]]]));
    expect(rows.map((row) => (row.type === 'group' ? `g:${row.revision?.code ?? '-'}` : `t:${row.task.id}`))).toEqual(['g:A', 't:11', 'g:B', 't:12', 't:10', 'g:-', 't:13']);
    const groupB = rows.find((row) => row.type === 'group' && row.revision?.code === 'B');
    expect(groupB).toMatchObject({ taskCount: 2, span: { start: '2027-03-01', end: '2027-03-22' } });
  });

  it('keeps undated tasks in the list (no bar) and marks undated groups', () => {
    const rows = buildGanttRows([], [task({ id: 5 })], new Map());
    expect(rows[0]).toMatchObject({ type: 'group', span: { kind: 'undated', start: null } });
    expect(rows[1]).toMatchObject({ type: 'task', span: { kind: 'undated' } });
  });
});
