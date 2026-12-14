import { describe, expect, it } from 'vitest';
import { task } from '../test/factories';
import { conflictNames, filterLinkCandidates, hasLinks, linkCandidates, linkSummary, recalcOutcome } from './taskLinks';

const tasks = [
  task({ id: 1, name: 'Progettazione' }),
  task({ id: 2, name: 'cablaggio' }),
  task({ id: 3, name: 'Collaudo', start_linked_to_ids: [1, 2], end_linked_to_ids: [99] }),
  task({ id: 4, name: 'Altro progetto', project_id: 2 }),
];

describe('task links helpers', () => {
  it('offers only tasks of the same project, excluding the task itself, sorted by name', () => {
    expect(linkCandidates(tasks, 3, 1).map((t) => t.id)).toEqual([2, 1]);
    expect(linkCandidates(tasks, null, 1).map((t) => t.id)).toEqual([2, 3, 1]);
  });

  it('filters by name but keeps the selected tasks visible', () => {
    const candidates = linkCandidates(tasks, 3, 1);
    expect(filterLinkCandidates(candidates, 'PROG', []).map((t) => t.id)).toEqual([1]);
    expect(filterLinkCandidates(candidates, 'prog', [2]).map((t) => t.id)).toEqual([2, 1]);
    expect(filterLinkCandidates(candidates, '  ', [])).toHaveLength(2);
  });

  it('resolves predecessors and successors, ignoring unknown ids', () => {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const summary = linkSummary(tasks[2], byId);
    expect(summary.after.map((t) => t.name)).toEqual(['Progettazione', 'cablaggio']);
    expect(summary.before).toEqual([]);
    expect(hasLinks(tasks[2])).toBe(true);
    expect(hasLinks(tasks[0])).toBe(false);
    expect(conflictNames([1, 42], byId)).toEqual(['Progettazione', '#42']);
  });

  it('classifies the recalculation result', () => {
    expect(recalcOutcome({ skipped: true, changed: [] })).toBe('skipped');
    expect(recalcOutcome({ skipped: false, changed: [] })).toBe('unchanged');
    expect(recalcOutcome({ skipped: false, changed: [{ task_id: 1, task_name: 'A', start_date: null, due_date: null }] })).toBe('changed');
  });
});
