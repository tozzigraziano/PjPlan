import { beforeEach, describe, expect, it } from 'vitest';
import { project, slot, task } from '../test/factories';
import { useBoardStore } from '../stores/board';
import { applyBoardEffect, boardEffect } from './boardInvalidation';

const board = () => ({
  resources: [],
  projects: [project({ id: 1 }), project({ id: 2 })],
  tasks: [task({ id: 10, project_id: 1 }), task({ id: 11, project_id: 1 }), task({ id: 20, project_id: 2 })],
  slots: [slot({ id: 100, task_id: 10 }), slot({ id: 101, task_id: 20 })],
});

describe('boardEffect', () => {
  it('maps deletions of projects and tasks to removals', () => {
    expect(boardEffect('delete', '/projects/5')).toEqual({ kind: 'remove-project', id: 5 });
    expect(boardEffect('DELETE', '/projects/5/')).toEqual({ kind: 'remove-project', id: 5 });
    expect(boardEffect('delete', '/tasks/7')).toEqual({ kind: 'remove-task', id: 7 });
  });

  it('marks the cache stale for writes that change projects, tasks, slots, time logs or resources', () => {
    for (const [method, url] of [
      ['post', '/projects'],
      ['put', '/projects/5'],
      ['post', '/projects/5/copy'],
      ['post', '/projects/5/tasks'],
      ['post', '/projects/5/folders'],
      ['put', '/folders/9'],
      ['delete', '/folders/9'],
      ['delete', '/projects/5/milestones/3'],
      ['put', '/tasks/7'],
      ['post', '/tasks/7/copy'],
      ['put', '/tasks/7/move'],
      ['post', '/tasks/7/slots'],
      ['delete', '/tasks/7/slots/2'],
      ['post', '/tasks/7/time-logs'],
      ['post', '/templates/3/apply'],
      ['post', '/import'],
      ['put', '/resources/4'],
      ['post', '/utils/calculate-dates'],
    ] as const) {
      expect(boardEffect(method, url), `${method} ${url}`).toEqual({ kind: 'stale' });
    }
  });

  it('ignores reads and unrelated writes', () => {
    expect(boardEffect('get', '/projects/5')).toEqual({ kind: 'none' });
    expect(boardEffect('post', '/tasks/7/comments')).toEqual({ kind: 'none' });
    expect(boardEffect('post', '/projects/5/updates')).toEqual({ kind: 'none' });
    expect(boardEffect('put', '/notifications/3/read')).toEqual({ kind: 'none' });
    expect(boardEffect('post', '/auth/login')).toEqual({ kind: 'none' });
  });
});

describe('applyBoardEffect', () => {
  it('removes a deleted project with its tasks and slots', () => {
    const next = applyBoardEffect(board(), { kind: 'remove-project', id: 1 });
    expect(next.projects.map((p) => p.id)).toEqual([2]);
    expect(next.tasks.map((t) => t.id)).toEqual([20]);
    expect(next.slots.map((s) => s.id)).toEqual([101]);
  });

  it('removes a deleted task with its slots and leaves the rest untouched', () => {
    const original = board();
    const next = applyBoardEffect(original, { kind: 'remove-task', id: 10 });
    expect(next.tasks.map((t) => t.id)).toEqual([11, 20]);
    expect(next.slots.map((s) => s.id)).toEqual([101]);
    expect(applyBoardEffect(original, { kind: 'stale' })).toBe(original);
  });
});

describe('board store invalidation', () => {
  beforeEach(() => useBoardStore.getState().reset());

  it('drops a deleted project immediately and marks the cache stale so views reload', () => {
    useBoardStore.setState({ data: board(), loadedAt: Date.now() });
    useBoardStore.getState().applyEffect(boardEffect('delete', '/projects/1'));
    const state = useBoardStore.getState();
    expect(state.data?.projects.map((p) => p.id)).toEqual([2]);
    expect(state.data?.tasks.every((t) => t.project_id === 2)).toBe(true);
    expect(state.loadedAt).toBe(0);
  });

  it('invalidates on creation/copy without dropping data and ignores unrelated writes', () => {
    useBoardStore.setState({ data: board(), loadedAt: Date.now() });
    useBoardStore.getState().applyEffect(boardEffect('post', '/tasks/7/comments'));
    expect(useBoardStore.getState().loadedAt).not.toBe(0);
    useBoardStore.getState().applyEffect(boardEffect('post', '/projects/1/copy'));
    expect(useBoardStore.getState().loadedAt).toBe(0);
    expect(useBoardStore.getState().data?.projects).toHaveLength(2);
  });
});
