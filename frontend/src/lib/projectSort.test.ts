import { describe, expect, it } from 'vitest';
import type { Project } from '../api/types';
import { project as projectFactory } from '../test/factories';
import {
  DEFAULT_PROJECT_SORT,
  compareProjects,
  duplicateProjectCodes,
  loadProjectSort,
  naturalCompare,
  saveProjectSort,
  sortProjects,
} from './projectSort';

const make = (id: number, over: Partial<Project>) => projectFactory({ id, name: `P${id}`, code: null, ...over });

const context = {
  clientName: (id: number | null) => ({ 1: 'Zeta', 2: 'Alfa' })[id ?? 0] ?? '',
  managerLabel: (id: number | null) => ({ 7: 'bruno@x.it', 8: 'anna@x.it' })[id ?? 0] ?? '',
};
const names = (projects: Project[]) => projects.map((project) => project.name);

describe('naturalCompare', () => {
  it('orders numbers inside strings numerically and ignores case', () => {
    expect(['P-10', 'p-2', 'P-1'].sort(naturalCompare)).toEqual(['P-1', 'p-2', 'P-10']);
    expect(naturalCompare('abc', 'ABC')).toBe(0);
  });
});

describe('sortProjects', () => {
  const projects = [
    make(1, { name: 'Gamma', code: 'P-10', client_id: 1, project_manager_id: 7, sort_order: 2 }),
    make(2, { name: 'alfa', code: 'P-2', client_id: 2, project_manager_id: null, sort_order: 0 }),
    make(3, { name: 'Beta', code: null, client_id: null, project_manager_id: 8, sort_order: 1 }),
    make(4, { name: 'Delta', code: '  ', client_id: 1, project_manager_id: 8, sort_order: 3 }),
  ];

  it('sorts by code naturally with empty codes last (also descending)', () => {
    expect(names(sortProjects(projects, DEFAULT_PROJECT_SORT, context))).toEqual(['alfa', 'Gamma', 'Beta', 'Delta']);
    expect(names(sortProjects(projects, { key: 'code', dir: 'desc' }, context))).toEqual(['Gamma', 'alfa', 'Beta', 'Delta']);
  });

  it('sorts by name, client and project manager', () => {
    expect(names(sortProjects(projects, { key: 'name', dir: 'asc' }, context))).toEqual(['alfa', 'Beta', 'Delta', 'Gamma']);
    expect(names(sortProjects(projects, { key: 'name', dir: 'desc' }, context))).toEqual(['Gamma', 'Delta', 'Beta', 'alfa']);
    expect(names(sortProjects(projects, { key: 'client', dir: 'asc' }, context))).toEqual(['alfa', 'Gamma', 'Delta', 'Beta']);
    expect(names(sortProjects(projects, { key: 'manager', dir: 'asc' }, context))).toEqual(['Beta', 'Delta', 'Gamma', 'alfa']);
  });

  it('uses the stored manual order and does not mutate the input', () => {
    const before = names(projects);
    expect(names(sortProjects(projects, { key: 'manual', dir: 'asc' }, context))).toEqual(['alfa', 'Beta', 'Gamma', 'Delta']);
    expect(names(sortProjects(projects, { key: 'manual', dir: 'desc' }, context))).toEqual(['Delta', 'Gamma', 'Beta', 'alfa']);
    expect(names(projects)).toEqual(before);
  });

  it('compareProjects (pickers) orders by code then name', () => {
    expect(names([...projects, make(5, { name: 'Aaa', code: 'P-2' })].sort(compareProjects))).toEqual(['Aaa', 'alfa', 'Gamma', 'Beta', 'Delta']);
  });
});

describe('duplicateProjectCodes', () => {
  it('finds codes used by more than one project ignoring case and spaces, but not empty ones', () => {
    const duplicates = duplicateProjectCodes([
      { code: 'ABC' },
      { code: ' abc ' },
      { code: 'X' },
      { code: null },
      { code: '' },
      { code: '  ' },
    ]);
    expect([...duplicates]).toEqual(['abc']);
  });
});

describe('persisted sort', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };

  it('is stored per user and falls back to the default for invalid values', () => {
    const storage = memory();
    expect(loadProjectSort(1, storage)).toEqual(DEFAULT_PROJECT_SORT);
    saveProjectSort(1, { key: 'client', dir: 'desc' }, storage);
    expect(loadProjectSort(1, storage)).toEqual({ key: 'client', dir: 'desc' });
    expect(loadProjectSort(2, storage)).toEqual(DEFAULT_PROJECT_SORT);
    storage.setItem('pjplan.projects.sort.3', '{"key":"nope","dir":"asc"}');
    expect(loadProjectSort(3, storage)).toEqual(DEFAULT_PROJECT_SORT);
    storage.setItem('pjplan.projects.sort.4', 'not json');
    expect(loadProjectSort(4, storage)).toEqual(DEFAULT_PROJECT_SORT);
  });
});
