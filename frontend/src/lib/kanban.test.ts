import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Task } from '../api/types';
import { slot, task } from '../test/factories';
import { canChangeStatus, changeTaskStatus, filterKanbanTasks, groupByStatus, KANBAN_COLUMNS, NO_KANBAN_FILTERS } from './kanban';

describe('kanban grouping and filters', () => {
  const tasks = [
    task({ id: 1, status: 'open', due_date: '2027-05-01', project_id: 1, task_owner_id: 5 }),
    task({ id: 2, status: 'open', due_date: null, project_id: 1, task_owner_id: 6 }),
    task({ id: 3, status: 'open', due_date: '2027-04-01', project_id: 2, task_owner_id: 5 }),
    task({ id: 4, status: 'completed', project_id: 2 }),
  ];

  it('has one column per task status and orders cards by due date (undated last)', () => {
    expect(KANBAN_COLUMNS).toEqual(['open', 'in_progress', 'completed', 'paused', 'cancelled']);
    const columns = groupByStatus(tasks);
    expect(columns.open.map((t) => t.id)).toEqual([3, 1, 2]);
    expect(columns.completed.map((t) => t.id)).toEqual([4]);
    expect(columns.cancelled).toEqual([]);
  });

  it('filters by project, owner and resource (through the slots of the task)', () => {
    const slots = [slot({ task_id: 3, resource_id: 9 }), slot({ id: 2, task_id: 4, resource_id: 8 })];
    expect(filterKanbanTasks(tasks, slots, { ...NO_KANBAN_FILTERS, projectId: 1 }).map((t) => t.id)).toEqual([1, 2]);
    expect(filterKanbanTasks(tasks, slots, { ...NO_KANBAN_FILTERS, ownerId: 5 }).map((t) => t.id)).toEqual([1, 3]);
    expect(filterKanbanTasks(tasks, slots, { ...NO_KANBAN_FILTERS, resourceId: 9 }).map((t) => t.id)).toEqual([3]);
    expect(filterKanbanTasks(tasks, slots, { projectId: 2, ownerId: 5, resourceId: 9 }).map((t) => t.id)).toEqual([3]);
  });

  it('allows status changes only with update permission on an open project', () => {
    expect(canChangeStatus({ status: 'open' }, true)).toBe(true);
    expect(canChangeStatus({ status: 'closed' }, true)).toBe(false);
    expect(canChangeStatus({ status: 'open' }, false)).toBe(false);
    expect(canChangeStatus(undefined, true)).toBe(false);
  });
});

describe('changeTaskStatus (optimistic update with rollback)', () => {
  const original = task({ id: 7, status: 'open', remaining_hours: 10 });

  it('moves the card immediately, then applies the task returned by the server', async () => {
    const applied: Task[] = [];
    const saved = task({ id: 7, status: 'completed', remaining_hours: 0, completion_pct: 100 });
    const update = vi.fn().mockResolvedValue(saved);
    const result = await changeTaskStatus(original, 'completed', { update, apply: (t) => applied.push(t) });
    expect(update).toHaveBeenCalledWith(7, { status: 'completed' });
    expect(applied.map((t) => t.status)).toEqual(['completed', 'completed']);
    expect(applied[0].remaining_hours).toBe(10); // ottimistico: solo lo stato cambia
    expect(applied[1]).toBe(saved);
    expect(result).toEqual({ ok: true, task: saved });
  });

  it('rolls back to the exact previous task and returns the error when the server refuses', async () => {
    const applied: Task[] = [];
    const error = new ApiError(409, 'PROJECT_CLOSED', 'The project is closed');
    const result = await changeTaskStatus(original, 'in_progress', {
      update: () => Promise.reject(error),
      apply: (t) => applied.push(t),
    });
    expect(applied.map((t) => t.status)).toEqual(['in_progress', 'open']);
    expect(applied.at(-1)).toBe(original);
    expect(result).toEqual({ ok: false, error });
  });

  it('does nothing when the status does not change', async () => {
    const update = vi.fn();
    const apply = vi.fn();
    expect(await changeTaskStatus(original, 'open', { update, apply })).toEqual({ ok: true, task: original });
    expect(update).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });
});
