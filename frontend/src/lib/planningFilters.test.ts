import { describe, expect, it } from 'vitest';
import { project, task } from '../test/factories';
import {
  clientNameOf,
  isUnassigned,
  matchesKeywords,
  normalizeText,
  projectOptionLabel,
  searchKeywords,
  taskSearchText,
  unassignedCounts,
} from './planningFilters';

const labels = { clientCode: 'Cod. cliente', closed: 'chiuso', unassigned: (n: number) => `${n} da assegnare` };

describe('keyword search', () => {
  it('ignores case and accents', () => {
    expect(normalizeText('Città ÀÉÎõü')).toBe('citta aeiou');
    expect(matchesKeywords('Impianto di Verniciatura – Città', searchKeywords('VERNICIATURA citta'))).toBe(true);
  });

  it('needs every keyword, in any order, and accepts partial words', () => {
    const text = 'Saldatura telaio\nProgetto Alfa\nACME S.p.A.';
    expect(matchesKeywords(text, searchKeywords('acme saldat'))).toBe(true);
    expect(matchesKeywords(text, searchKeywords('telaio   alfa'))).toBe(true);
    expect(matchesKeywords(text, searchKeywords('telaio beta'))).toBe(false);
    expect(matchesKeywords(text, searchKeywords('   '))).toBe(true);
    expect(searchKeywords('Alfa alfa  ALFA')).toEqual(['alfa']);
  });
});

describe('taskSearchText', () => {
  it('covers task data, project name/codes and client name', () => {
    const text = taskSearchText(task({ name: 'Cablaggio', description: 'quadro elettrico', annotation: 'urgente', notes: 'ordinare cavi' }), {
      project: { name: 'Linea 3', code: 'P-2027-01', client_code: 'CLI-9' },
      clientName: 'Rossi Impianti',
      statusLabel: 'In corso',
      locationLabel: 'Presso il cliente',
      ownerLabel: 'mario@test.it',
    });
    for (const q of ['cablaggio', 'quadro', 'URGENTE', 'cavi', 'linea', 'p-2027', 'cli-9', 'rossi', 'in corso', 'presso', 'mario@']) {
      expect(matchesKeywords(text, searchKeywords(q)), q).toBe(true);
    }
    expect(matchesKeywords(text, searchKeywords('cablaggio verdi'))).toBe(false);
  });

  it('works without context and skips empty parts', () => {
    expect(taskSearchText(task({ name: 'Solo nome', description: null, notes: null, annotation: null }))).toBe('Solo nome');
  });
});

describe('unassigned tasks', () => {
  const projects = [project({ id: 1, status: 'open' }), project({ id: 2, status: 'closed' }), project({ id: 3, status: 'open' })];
  const tasks = [
    task({ id: 1, project_id: 1, unallocated_hours: 4 }),
    task({ id: 2, project_id: 1, unallocated_hours: 2, allocated_hours: 8 }),
    task({ id: 3, project_id: 1, unallocated_hours: 0, allocated_hours: 10 }),
    task({ id: 4, project_id: 1, unallocated_hours: 5, status: 'completed' }),
    task({ id: 5, project_id: 1, unallocated_hours: 5, status: 'cancelled' }),
    task({ id: 6, project_id: 1, unallocated_hours: 5, status: 'paused' }),
    task({ id: 7, project_id: 2, unallocated_hours: 5 }),
    task({ id: 8, project_id: 99, unallocated_hours: 5 }),
  ];

  it('counts open, not completed/cancelled tasks of open projects with hours still to allocate', () => {
    expect(unassignedCounts(tasks, projects)).toEqual(new Map([[1, 3]]));
    expect(isUnassigned(tasks[0], projects[0])).toBe(true);
    expect(isUnassigned(tasks[6], projects[1])).toBe(false);
    expect(isUnassigned(tasks[7], undefined)).toBe(false);
  });
});

describe('projectOptionLabel', () => {
  const base = project({ id: 1, name: 'Linea 3', code: 'P-01', client_code: 'CLI-9', status: 'open' });

  it('shows code, client, client code and the unassigned count', () => {
    expect(projectOptionLabel(base, 'Rossi', 3, labels)).toBe('P-01 · Linea 3 — Rossi · Cod. cliente: CLI-9 · 3 da assegnare');
  });

  it('omits missing parts and flags closed projects instead of the count', () => {
    expect(projectOptionLabel({ ...base, code: null, client_code: null }, null, 0, labels)).toBe('Linea 3 · 0 da assegnare');
    expect(projectOptionLabel({ ...base, status: 'closed' }, 'Rossi', 0, labels)).toBe('P-01 · Linea 3 — Rossi · Cod. cliente: CLI-9 · chiuso');
  });

  it('resolves the client name from the loaded clients', () => {
    expect(clientNameOf(base, [{ id: 5, name: 'Rossi' }])).toBeNull();
    expect(clientNameOf({ client_id: 5 }, [{ id: 5, name: 'Rossi' }])).toBe('Rossi');
    expect(clientNameOf({ client_id: null }, [{ id: 5, name: 'Rossi' }])).toBeNull();
  });
});
