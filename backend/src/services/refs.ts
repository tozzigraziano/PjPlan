// Controlli di esistenza dei riferimenti condivisi dai sotto-moduli di progetto.
import { unprocessable } from '../lib/errors';
import type { Db } from './calendar';

export async function assertResourceExists(db: Db, resourceId: number, field = 'resource_id'): Promise<void> {
  const resource = await db.resource.findUnique({ where: { id: resourceId }, select: { id: true } });
  if (!resource) throw unprocessable(`${field} does not reference an existing resource`, 'INVALID_RESOURCE');
}

export async function assertResourcesExist(db: Db, resourceIds: number[], field = 'resource_ids'): Promise<void> {
  const unique = [...new Set(resourceIds)];
  if (unique.length === 0) return;
  const count = await db.resource.count({ where: { id: { in: unique } } });
  if (count !== unique.length) {
    throw unprocessable(`${field} contains ids that do not reference existing resources`, 'INVALID_RESOURCE');
  }
}

export async function assertUserExists(db: Db, userId: number, field: string): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw unprocessable(`${field} does not reference an existing user`, 'INVALID_USER');
}

/** Il task deve esistere e appartenere al progetto indicato. */
export async function assertTaskOfProject(db: Db, taskId: number, projectId: number, field = 'task_id'): Promise<void> {
  const task = await db.task.findUnique({ where: { id: taskId }, select: { projectId: true } });
  if (task?.projectId !== projectId) {
    throw unprocessable(`${field} must reference a task of the same project`, 'INVALID_TASK');
  }
}

/** L'offerta deve esistere e appartenere al progetto indicato. */
export async function assertOfferOfProject(db: Db, offerId: number, projectId: number, field = 'offer_id'): Promise<void> {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { projectId: true } });
  if (offer?.projectId !== projectId) {
    throw unprocessable(`${field} must reference an offer of the same project`, 'INVALID_OFFER');
  }
}
