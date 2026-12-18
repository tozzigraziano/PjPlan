// Stato delle revisioni e stato del progetto che ne deriva (feedback 33).
import type { ProjectStatus } from '@prisma/client';
import type { Db } from './calendar';

/**
 * Con almeno una revisione lo stato del progetto deriva dalle revisioni: aperto se almeno una è aperta, chiuso se tutte
 * sono chiuse. Senza revisioni resta lo stato impostato a mano.
 */
export function deriveProjectStatus(revisionStatuses: ProjectStatus[], current: ProjectStatus): ProjectStatus {
  if (revisionStatuses.length === 0) return current;
  return revisionStatuses.includes('open') ? 'open' : 'closed';
}

/** Riallinea projects.status alle revisioni (da chiamare dentro la transazione che le modifica). */
export async function syncProjectStatus(db: Db, projectId: number): Promise<ProjectStatus> {
  const [project, revisions] = await Promise.all([
    db.project.findUniqueOrThrow({ where: { id: projectId }, select: { status: true } }),
    db.projectRevision.findMany({ where: { projectId }, select: { status: true } }),
  ]);
  const status = deriveProjectStatus(
    revisions.map((revision) => revision.status),
    project.status,
  );
  if (status !== project.status) await db.project.update({ where: { id: projectId }, data: { status } });
  return status;
}

/**
 * Migrazione dei dati esistenti (idempotente, chiamata dal seed): prima di questa funzione le revisioni non avevano
 * uno stato e il progetto poteva essere chiuso a mano. Un progetto chiuso con revisioni ancora aperte le chiude tutte,
 * così lo stato derivato coincide con quello salvato; poi si riallineano i progetti rimasti incoerenti.
 */
export async function migrateRevisionStatuses(db: Db): Promise<number> {
  const closed = await db.projectRevision.updateMany({
    where: { status: 'open', project: { status: 'closed' } },
    data: { status: 'closed' },
  });
  const projects = await db.project.findMany({ where: { revisions: { some: {} } }, select: { id: true } });
  for (const project of projects) await syncProjectStatus(db, project.id);
  return closed.count;
}
