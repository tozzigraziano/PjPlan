import { describe, expect, it } from 'vitest';
import type { TaskFolder } from '../api/types';
import { task } from '../test/factories';
import { arrowAnchor, dropPosition, planFolderDrop, planTaskDrop } from './treeDnd';

const totals = {
  planned_hours: 0,
  allocated_hours: 0,
  unallocated_hours: 0,
  logged_hours: 0,
  remaining_hours: 0,
  completion_pct: 0,
  over_planned: false,
  excess_hours: 0,
  task_count: 0,
};
const folder = (id: number, parent: number | null, revision: number | null = 7): TaskFolder => ({
  id,
  project_id: 1,
  revision_id: revision,
  parent_id: parent,
  name: `F${id}`,
  sort_order: id,
  ...totals,
});

const folders = [folder(1, null), folder(2, 1), folder(3, 2), folder(4, null), folder(5, null, null)];
const tasks = [
  task({ id: 10, revision_id: 7, folder_id: 2, sort_order: 1 }),
  task({ id: 11, revision_id: 7, folder_id: 2, sort_order: 2 }),
  task({ id: 12, revision_id: 7, folder_id: 2, sort_order: 3 }),
  task({ id: 13, revision_id: 7, folder_id: null, sort_order: 4 }),
];

describe('planTaskDrop', () => {
  it('drops before or after another task, in that task\'s container', () => {
    expect(planTaskDrop(13, { kind: 'task', id: 11, position: 'before' }, tasks, folders)).toEqual({ revision_id: 7, folder_id: 2, before_task_id: 11 });
    expect(planTaskDrop(13, { kind: 'task', id: 11, position: 'after' }, tasks, folders)).toEqual({ revision_id: 7, folder_id: 2, before_task_id: 12 });
    expect(planTaskDrop(13, { kind: 'task', id: 12, position: 'after' }, tasks, folders)).toEqual({ revision_id: 7, folder_id: 2, before_task_id: null });
    // il task trascinato non conta come fratello: dopo 10 con 11 trascinato → davanti a 12
    expect(planTaskDrop(11, { kind: 'task', id: 10, position: 'after' }, tasks, folders)?.before_task_id).toBe(12);
  });

  it('drops into a folder (with its revision) or on a revision heading (root, any revision incl. none)', () => {
    expect(planTaskDrop(13, { kind: 'folder', id: 3 }, tasks, folders)).toEqual({ revision_id: 7, folder_id: 3, before_task_id: null });
    expect(planTaskDrop(10, { kind: 'revision', id: 9 }, tasks, folders)).toEqual({ revision_id: 9, folder_id: null, before_task_id: null });
    expect(planTaskDrop(10, { kind: 'revision', id: null }, tasks, folders)).toEqual({ revision_id: null, folder_id: null, before_task_id: null });
  });

  it('ignores a drop on itself or on unknown targets', () => {
    expect(planTaskDrop(10, { kind: 'task', id: 10, position: 'before' }, tasks, folders)).toBeNull();
    expect(planTaskDrop(10, { kind: 'task', id: 99, position: 'before' }, tasks, folders)).toBeNull();
    expect(planTaskDrop(10, { kind: 'folder', id: 99 }, tasks, folders)).toBeNull();
  });
});

describe('planFolderDrop', () => {
  it('nests into another folder, or moves to the root of a revision', () => {
    expect(planFolderDrop(4, { kind: 'folder', id: 3 }, folders)).toEqual({ parent_id: 3, before_folder_id: null });
    expect(planFolderDrop(3, { kind: 'revision', id: 9 }, folders)).toEqual({ parent_id: null, revision_id: 9, before_folder_id: null });
    expect(planFolderDrop(4, { kind: 'revision', id: null }, folders)).toEqual({ parent_id: null, revision_id: null, before_folder_id: null });
  });

  it('refuses cycles, no-ops, tasks and levels beyond 10', () => {
    expect(planFolderDrop(1, { kind: 'folder', id: 1 }, folders)).toBeNull();
    expect(planFolderDrop(1, { kind: 'folder', id: 3 }, folders)).toBeNull();
    expect(planFolderDrop(3, { kind: 'folder', id: 2 }, folders)).toBeNull();
    expect(planFolderDrop(4, { kind: 'revision', id: 7 }, folders)).toBeNull();
    expect(planFolderDrop(4, { kind: 'task', id: 10, position: 'before' }, folders)).toBeNull();
    const chain = Array.from({ length: 10 }, (_, i) => folder(100 + i, i === 0 ? null : 99 + i));
    expect(planFolderDrop(4, { kind: 'folder', id: 109 }, [...chain, folder(4, null)])).toBeNull();
    expect(planFolderDrop(4, { kind: 'folder', id: 108 }, [...chain, folder(4, null)])).not.toBeNull();
  });
});

describe('keyboard helpers', () => {
  it('picks the anchor for the up/down arrows', () => {
    expect(arrowAnchor([1, 2, 3], 1, -1)).toBe(1);
    expect(arrowAnchor([1, 2, 3], 0, 1)).toBe(3);
    expect(arrowAnchor([1, 2, 3], 1, 1)).toBeNull();
    expect(arrowAnchor([1, 2, 3], 0, -1)).toBeUndefined();
    expect(arrowAnchor([1, 2, 3], 2, 1)).toBeUndefined();
  });

  it('splits a row in a before/after half', () => {
    expect(dropPosition(10, { top: 0, height: 40 })).toBe('before');
    expect(dropPosition(30, { top: 0, height: 40 })).toBe('after');
  });
});
