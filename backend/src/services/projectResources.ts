// Risorse che hanno contribuito a un progetto: ore consuntivate (time_logs) e ore assegnate (slot) per risorsa e task.
import { notFound } from '../lib/errors';
import { round2 } from '../lib/progress';
import type { Db } from './calendar';

export interface ProjectResourceTask {
  task_id: number;
  name: string;
  logged_hours: number | null;
  allocated_hours: number | null;
}

export interface ProjectResourceRow {
  resource_id: number;
  first_name: string;
  last_name: string;
  resource_type_id: number;
  resource_type_name: string;
  role_label: string | null;
  logged_hours: number | null;
  allocated_hours: number | null;
  tasks: ProjectResourceTask[];
}

export interface ProjectResourcesOptions {
  /** Se valorizzato, solo questa risorsa (data_scope = own). */
  onlyResourceId?: number;
  /** Senza permesso di lettura dei time_logs / degli slot i relativi valori sono null. */
  includeLogged: boolean;
  includeAllocated: boolean;
}

/**
 * Risorse con almeno un consuntivo o uno slot su task del progetto. Quattro query aggregate, nessun N+1:
 * le risorse con soli slot compaiono con 0 ore consuntivate.
 */
export async function projectResources(db: Db, projectId: number, options: ProjectResourcesOptions): Promise<ProjectResourceRow[]> {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw notFound('Project not found');

  const resourceFilter = options.onlyResourceId !== undefined ? { resourceId: options.onlyResourceId } : {};
  const where = { task: { projectId }, ...resourceFilter };
  const [logs, slots] = await Promise.all([
    options.includeLogged
      ? db.timeLog.groupBy({ by: ['resourceId', 'taskId'], where, _sum: { hours: true } })
      : Promise.resolve([]),
    options.includeAllocated
      ? db.allocationSlot.groupBy({ by: ['resourceId', 'taskId'], where, _sum: { allocatedHours: true } })
      : Promise.resolve([]),
  ]);

  const perResource = new Map<number, Map<number, { logged: number; allocated: number }>>();
  const cell = (resourceId: number, taskId: number) => {
    const tasks = perResource.get(resourceId) ?? new Map<number, { logged: number; allocated: number }>();
    perResource.set(resourceId, tasks);
    const entry = tasks.get(taskId) ?? { logged: 0, allocated: 0 };
    tasks.set(taskId, entry);
    return entry;
  };
  for (const row of logs) cell(row.resourceId, row.taskId).logged += row._sum.hours ?? 0;
  for (const row of slots) cell(row.resourceId, row.taskId).allocated += row._sum.allocatedHours ?? 0;
  if (perResource.size === 0) return [];

  const taskIds = [...new Set([...perResource.values()].flatMap((tasks) => [...tasks.keys()]))];
  const [resources, tasks] = await Promise.all([
    db.resource.findMany({
      where: { id: { in: [...perResource.keys()] } },
      include: { resourceType: { select: { name: true } } },
    }),
    db.task.findMany({ where: { id: { in: taskIds } }, select: { id: true, name: true, sortOrder: true } }),
  ]);
  const taskById = new Map(tasks.map((task) => [task.id, task]));

  return resources
    .map((resource): ProjectResourceRow => {
      const entries = [...(perResource.get(resource.id) ?? [])]
        .map(([taskId, value]) => ({ task: taskById.get(taskId), value }))
        .filter((item): item is { task: NonNullable<typeof item.task>; value: { logged: number; allocated: number } } => !!item.task)
        .sort((a, b) => a.task.sortOrder - b.task.sortOrder || a.task.id - b.task.id);
      const sum = (pick: (value: { logged: number; allocated: number }) => number) =>
        round2(entries.reduce((total, item) => total + pick(item.value), 0));
      return {
        resource_id: resource.id,
        first_name: resource.firstName,
        last_name: resource.lastName,
        resource_type_id: resource.resourceTypeId,
        resource_type_name: resource.resourceType.name,
        role_label: resource.roleLabel,
        logged_hours: options.includeLogged ? sum((value) => value.logged) : null,
        allocated_hours: options.includeAllocated ? sum((value) => value.allocated) : null,
        tasks: entries.map((item) => ({
          task_id: item.task.id,
          name: item.task.name,
          logged_hours: options.includeLogged ? round2(item.value.logged) : null,
          allocated_hours: options.includeAllocated ? round2(item.value.allocated) : null,
        })),
      };
    })
    .sort(
      (a, b) =>
        (b.logged_hours ?? 0) - (a.logged_hours ?? 0) ||
        (b.allocated_hours ?? 0) - (a.allocated_hours ?? 0) ||
        a.last_name.localeCompare(b.last_name) ||
        a.first_name.localeCompare(b.first_name),
    );
}
