import { describe, expect, it } from 'vitest';
import type { TaskFolder } from '../api/types';
import { task } from '../test/factories';
import { parseClipboard, pasteRequest } from './taskClipboard';
import { buildRevisionTree, flattenFolders, folderOptions, folderPathNames, folderSubtree } from './taskFolders';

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
const folder = (id: number, name: string, parent: number | null, revision: number | null = null, sort = id): TaskFolder => ({
  id,
  project_id: 1,
  revision_id: revision,
  parent_id: parent,
  name,
  sort_order: sort,
  ...totals,
});

const folders = [
  folder(1, 'Assemblaggio', null, 7),
  folder(2, 'Gruppo', 1, 7),
  folder(3, 'Carpenteria', 2, 7),
  folder(4, 'Altro', null, 7, 0),
  folder(5, 'Fuori revisione', null, null),
];

describe('buildRevisionTree', () => {
  it('nests folders and tasks of the revision, folders first by order', () => {
    const tasks = [
      task({ id: 10, revision_id: 7, folder_id: 3 }),
      task({ id: 11, revision_id: 7, folder_id: null, sort_order: 2 }),
      task({ id: 12, revision_id: 7, folder_id: 1 }),
      task({ id: 13, revision_id: null, folder_id: 5 }),
    ];
    const tree = buildRevisionTree(
      folders,
      tasks.filter((t) => t.revision_id === 7),
      7,
    );
    expect(tree.folders.map((node) => node.folder.name)).toEqual(['Altro', 'Assemblaggio']);
    const top = tree.folders[1];
    expect(top.tasks.map((t) => t.id)).toEqual([12]);
    expect(top.folders[0].folders[0].folder.name).toBe('Carpenteria');
    expect(top.folders[0].folders[0].depth).toBe(2);
    expect(top.folders[0].folders[0].tasks.map((t) => t.id)).toEqual([10]);
    expect(tree.tasks.map((t) => t.id)).toEqual([11]);
    expect(buildRevisionTree(folders, [tasks[3]], null).folders.map((node) => node.folder.name)).toEqual(['Fuori revisione']);
  });

  it('puts tasks of unknown folders in the root and survives cycles', () => {
    const tree = buildRevisionTree([folder(1, 'A', 2, 7), folder(2, 'B', 1, 7)], [task({ id: 1, revision_id: 7, folder_id: 99 })], 7);
    expect(tree.tasks.map((t) => t.id)).toEqual([1]);
    expect(tree.folders).toEqual([]);
  });

  it('skips the content of collapsed folders when flattening', () => {
    const tree = buildRevisionTree(folders, [], 7);
    expect(flattenFolders(tree.folders, new Set()).map((n) => n.folder.name)).toEqual(['Altro', 'Assemblaggio', 'Gruppo', 'Carpenteria']);
    expect(flattenFolders(tree.folders, new Set([1])).map((n) => n.folder.name)).toEqual(['Altro', 'Assemblaggio']);
  });
});

describe('folder helpers', () => {
  it('builds paths, subtrees and parent options without the folder itself or its descendants', () => {
    expect(folderPathNames(folders, 3)).toEqual(['Assemblaggio', 'Gruppo', 'Carpenteria']);
    expect(folderPathNames(folders, null)).toEqual([]);
    expect([...folderSubtree(folders, 1)].sort()).toEqual([1, 2, 3]);
    expect(folderOptions(folders, 7).map((o) => o.label)).toEqual([
      'Altro',
      'Assemblaggio',
      'Assemblaggio / Gruppo',
      'Assemblaggio / Gruppo / Carpenteria',
    ]);
    expect(folderOptions(folders, 7, 1).map((o) => o.id)).toEqual([4]);
    expect(folderOptions(folders, null).map((o) => o.id)).toEqual([5]);
  });
});

describe('task clipboard', () => {
  const clip = { task_id: 5, name: 'Saldatura', project_id: 1, project_name: 'P1' };

  it('suffixes the name only when pasting in the same project, always targeting the current revision/folder', () => {
    expect(pasteRequest(clip, { projectId: 1, revisionId: 7, folderId: 3 }, 'copia')).toEqual({
      id: 5,
      body: { name: 'Saldatura (copia)', project_id: 1, revision_id: 7, folder_id: 3 },
    });
    expect(pasteRequest(clip, { projectId: 2, revisionId: null, folderId: null }, 'copia').body).toEqual({
      name: 'Saldatura',
      project_id: 2,
      revision_id: null,
      folder_id: null,
    });
  });

  it('parses only valid stored clipboards', () => {
    expect(parseClipboard(JSON.stringify(clip))).toEqual(clip);
    expect(parseClipboard(null)).toBeNull();
    expect(parseClipboard('not json')).toBeNull();
    expect(parseClipboard(JSON.stringify({ task_id: 'x' }))).toBeNull();
  });
});
