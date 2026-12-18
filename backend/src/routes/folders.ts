// Cartelle dei task (feedback 48): raggruppamenti organizzativi gerarchici dentro una revisione. Non hanno ore proprie:
// i totali sono la somma dei task discendenti. Usano i permessi della sezione "tasks".
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { idParamSchema, idSchema, nameSchema, paramIdSchema, sortOrderSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  assertFolderMove,
  assertNewFolderDepth,
  cascadeFolderRevision,
  findFolder,
  listFoldersWithTotals,
  nextFolderSortOrder,
  placeFolder,
  resolveFolderParent,
  serializeFolderWithTotals,
} from '../services/folders';
import { assertProjectOpen, findOpenProject, findProject } from '../services/tasks';

const nullableId = idSchema.nullable().optional();

const folderFields = {
  name: nameSchema,
  parent_id: nullableId,
  revision_id: nullableId,
  sort_order: sortOrderSchema.optional(),
  // Solo in modifica: posizione tra le cartelle con lo stesso padre (prima di quella; null = in fondo)
  before_folder_id: nullableId,
};
const { before_folder_id: _beforeFolderId, ...createFolderFields } = folderFields;
const createFolderSchema = z.strictObject(createFolderFields);
const updateFolderSchema = z.strictObject({ ...folderFields, name: nameSchema.optional() });

const projectParamsSchema = z.object({ projectId: paramIdSchema });

/** GET/POST /projects/:projectId/folders */
export function createProjectFoldersRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.tasks, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    await findProject(prisma, projectId);
    sendOk(res, await listFoldersWithTotals(prisma, projectId));
  });

  router.post('/', requirePermission(SECTION.tasks, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createFolderSchema.parse(req.body);
    const folder = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const parentId = body.parent_id ?? null;
      const revisionId = await resolveFolderParent(tx, projectId, parentId, body.revision_id, null);
      await assertNewFolderDepth(tx, projectId, parentId);
      return tx.taskFolder.create({
        data: {
          projectId,
          revisionId,
          parentId,
          name: body.name,
          sortOrder: body.sort_order ?? (await nextFolderSortOrder(tx, projectId, parentId)),
        },
      });
    });
    sendOk(res, await serializeFolderWithTotals(prisma, folder), 201);
  });

  return router;
}

/** GET/PUT/DELETE /folders/:id */
export function createFoldersRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/:id', requirePermission(SECTION.tasks, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, await serializeFolderWithTotals(prisma, await findFolder(prisma, id)));
  });

  // Rinominare, spostare (padre/revisione, con propagazione a sottocartelle e task) o riordinare la cartella.
  // Una sottocartella segue sempre la revisione del padre.
  router.put('/:id', requirePermission(SECTION.tasks, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateFolderSchema.parse(req.body);
    const folder = await prisma.$transaction(async (tx) => {
      const current = await findFolder(tx, id);
      assertProjectOpen(await findProject(tx, current.projectId));
      const parentId = body.parent_id !== undefined ? body.parent_id : current.parentId;
      const parentChanged = parentId !== current.parentId;
      if (parentChanged) await assertFolderMove(tx, current, parentId);
      const revisionId = await resolveFolderParent(tx, current.projectId, parentId, body.revision_id, current.revisionId);
      const updated = await tx.taskFolder.update({
        where: { id },
        data: {
          name: body.name,
          parentId,
          sortOrder: body.sort_order ?? (parentChanged ? await nextFolderSortOrder(tx, current.projectId, parentId) : undefined),
        },
      });
      if (revisionId !== current.revisionId) await cascadeFolderRevision(tx, updated, revisionId);
      if (body.before_folder_id !== undefined) {
        const placed = await tx.taskFolder.findUniqueOrThrow({ where: { id } });
        await placeFolder(tx, placed, body.before_folder_id);
      }
      return tx.taskFolder.findUniqueOrThrow({ where: { id } });
    });
    sendOk(res, await serializeFolderWithTotals(prisma, folder));
  });

  // Eliminare una cartella non elimina i task: sottocartelle e task salgono al livello del padre
  router.delete('/:id', requirePermission(SECTION.tasks, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      const current = await findFolder(tx, id);
      assertProjectOpen(await findProject(tx, current.projectId));
      await tx.taskFolder.updateMany({ where: { parentId: id }, data: { parentId: current.parentId } });
      await tx.task.updateMany({ where: { folderId: id }, data: { folderId: current.parentId } });
      await tx.taskFolder.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
