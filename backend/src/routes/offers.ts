import { Router, type Request, type Response } from 'express';
import { OfferStatus, type Prisma } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { round2 } from '../lib/progress';
import { sendOk } from '../lib/response';
import { serializeOffer, serializeOfferLine } from '../lib/serializers';
import {
  dateSchema,
  hoursSchema,
  idParamSchema,
  markdownSchema,
  nameSchema,
  paramIdSchema,
  sortOrderSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { removeStoredFiles, storedPathsOf } from '../services/attachmentStorage';
import type { Db } from '../services/calendar';
import { findOpenProject, findProject } from '../services/tasks';

// L'API usa i valori della specifica; in-corso corrisponde al valore Prisma in_corso (@map "in-corso")
const apiStatusSchema = z.enum(['in-corso', 'inviata', 'accettata', 'rifiutata']);
const toDbStatus = (status: z.infer<typeof apiStatusSchema>): OfferStatus =>
  status === 'in-corso' ? OfferStatus.in_corso : status;

const offerFields = {
  title: nameSchema,
  code: textSchema(100).optional(),
  status: apiStatusSchema.optional(),
  execution_start: dateSchema.nullable().optional(),
  execution_end: dateSchema.nullable().optional(),
  // Markdown
  notes: markdownSchema.optional(),
};
const createOfferSchema = z.strictObject(offerFields);
const updateOfferSchema = z.strictObject({ ...offerFields, title: nameSchema.optional() });
const copyOfferSchema = z.strictObject({ title: nameSchema.optional() });

const lineFields = {
  phase: nameSchema,
  estimated_hours: hoursSchema.optional(),
  unit_cost: z.number().finite().min(0).max(1_000_000_000).optional(),
  sort_order: sortOrderSchema.optional(),
  notes: textSchema(10_000).optional(),
};
const createLineSchema = z.strictObject(lineFields);
const updateLineSchema = z.strictObject({ ...lineFields, phase: nameSchema.optional() });

const projectParamsSchema = z.object({ projectId: paramIdSchema });
const offerChildParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });
const lineParamsSchema = z.object({ id: paramIdSchema, lineId: paramIdSchema });

const linesOrder = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

function assertExecutionPeriod(start: string | null | undefined, end: string | null | undefined): void {
  if (start && end && start > end) {
    throw unprocessable('execution_start must be on or before execution_end', 'INVALID_DATE_RANGE');
  }
}

async function loadOffer(db: Db, where: { id: number; projectId?: number }) {
  const offer = await db.offer.findFirst({ where, include: { lines: { orderBy: [...linesOrder] } } });
  if (!offer) throw notFound('Offer not found');
  return offer;
}

/** GET/POST/PUT/DELETE /projects/:projectId/offers (le righe sono incluse e hanno totali calcolati). */
export function createProjectOffersRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.offers, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    await findProject(prisma, projectId);
    const offers = await prisma.offer.findMany({
      where: { projectId },
      include: { lines: { orderBy: [...linesOrder] } },
      orderBy: [{ id: 'asc' }],
    });
    sendOk(
      res,
      offers.map((offer) => serializeOffer(offer, offer.lines)),
    );
  });

  router.get('/:childId', requirePermission(SECTION.offers, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = offerChildParamsSchema.parse(req.params);
    const offer = await loadOffer(prisma, { id: childId, projectId });
    sendOk(res, serializeOffer(offer, offer.lines));
  });

  router.post('/', requirePermission(SECTION.offers, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createOfferSchema.parse(req.body);
    assertExecutionPeriod(body.execution_start, body.execution_end);
    const offer = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      return tx.offer.create({
        data: {
          projectId,
          title: body.title,
          code: body.code || null,
          status: body.status ? toDbStatus(body.status) : 'in_corso',
          executionStart: body.execution_start ? toDbDate(body.execution_start) : null,
          executionEnd: body.execution_end ? toDbDate(body.execution_end) : null,
          notes: body.notes ?? null,
        },
      });
    });
    sendOk(res, serializeOffer(offer, []), 201);
  });

  router.put('/:childId', requirePermission(SECTION.offers, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = offerChildParamsSchema.parse(req.params);
    const body = updateOfferSchema.parse(req.body);
    const offer = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const existing = await tx.offer.findFirst({ where: { id: childId, projectId } });
      if (!existing) throw notFound('Offer not found');
      const data: Prisma.OfferUncheckedUpdateInput = {
        title: body.title,
        code: body.code === undefined ? undefined : body.code || null,
        status: body.status ? toDbStatus(body.status) : undefined,
        executionStart: body.execution_start === undefined ? undefined : body.execution_start ? toDbDate(body.execution_start) : null,
        executionEnd: body.execution_end === undefined ? undefined : body.execution_end ? toDbDate(body.execution_end) : null,
        notes: body.notes,
      };
      // Il periodo risultante (anche con una sola data modificata) deve restare coerente
      const start = data.executionStart === undefined ? existing.executionStart : (data.executionStart as Date | null);
      const end = data.executionEnd === undefined ? existing.executionEnd : (data.executionEnd as Date | null);
      if (start && end && start > end) {
        throw unprocessable('execution_start must be on or before execution_end', 'INVALID_DATE_RANGE');
      }
      await tx.offer.update({ where: { id: childId }, data });
      return loadOffer(tx, { id: childId });
    });
    sendOk(res, serializeOffer(offer, offer.lines));
  });

  // Le righe dell'offerta sono eliminate in cascata, come gli allegati (i file conservati vanno rimossi dal disco)
  router.delete('/:childId', requirePermission(SECTION.offers, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = offerChildParamsSchema.parse(req.params);
    const files = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const stored = await storedPathsOf(tx, { offerId: childId });
      const { count } = await tx.offer.deleteMany({ where: { id: childId, projectId } });
      if (count === 0) throw notFound('Offer not found');
      return stored;
    });
    await removeStoredFiles(files);
    sendOk(res, { deleted: true });
  });

  return router;
}

/** GET /offers/:id, GET/POST/PUT/DELETE /offers/:id/lines, POST /offers/:id/copy */
export function createOffersRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/:id', requirePermission(SECTION.offers, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const offer = await loadOffer(prisma, { id });
    sendOk(res, serializeOffer(offer, offer.lines));
  });

  // Duplica l'offerta (stesso progetto) con tutte le righe
  router.post('/:id/copy', requirePermission(SECTION.offers, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = copyOfferSchema.parse(req.body ?? {});
    const copy = await prisma.$transaction(async (tx) => {
      const source = await loadOffer(tx, { id });
      await findOpenProject(tx, source.projectId);
      const created = await tx.offer.create({
        data: {
          projectId: source.projectId,
          title: body.title ?? `${source.title} (copy)`.slice(0, 200),
          executionStart: source.executionStart,
          executionEnd: source.executionEnd,
          notes: source.notes,
          lines: {
            create: source.lines.map((line) => ({
              phase: line.phase,
              estimatedHours: line.estimatedHours,
              unitCost: line.unitCost,
              sortOrder: line.sortOrder,
              notes: line.notes,
            })),
          },
        },
      });
      return loadOffer(tx, { id: created.id });
    });
    sendOk(res, serializeOffer(copy, copy.lines), 201);
  });

  router.get('/:id/lines', requirePermission(SECTION.offers, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const offer = await loadOffer(prisma, { id });
    sendOk(res, offer.lines.map(serializeOfferLine));
  });

  router.get('/:id/lines/:lineId', requirePermission(SECTION.offers, 'read'), async (req: Request, res: Response) => {
    const { id, lineId } = lineParamsSchema.parse(req.params);
    const line = await prisma.offerLine.findFirst({ where: { id: lineId, offerId: id } });
    if (!line) throw notFound('Offer line not found');
    sendOk(res, serializeOfferLine(line));
  });

  router.post('/:id/lines', requirePermission(SECTION.offers, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = createLineSchema.parse(req.body);
    const line = await prisma.$transaction(async (tx) => {
      const offer = await loadOffer(tx, { id });
      await findOpenProject(tx, offer.projectId);
      const { _max } = await tx.offerLine.aggregate({ where: { offerId: id }, _max: { sortOrder: true } });
      return tx.offerLine.create({
        data: {
          offerId: id,
          phase: body.phase,
          estimatedHours: body.estimated_hours ?? 0,
          unitCost: round2(body.unit_cost ?? 0),
          sortOrder: body.sort_order ?? (_max.sortOrder ?? -1) + 1,
          notes: body.notes ?? null,
        },
      });
    });
    sendOk(res, serializeOfferLine(line), 201);
  });

  router.put('/:id/lines/:lineId', requirePermission(SECTION.offers, 'update'), async (req: Request, res: Response) => {
    const { id, lineId } = lineParamsSchema.parse(req.params);
    const body = updateLineSchema.parse(req.body);
    const line = await prisma.$transaction(async (tx) => {
      const offer = await loadOffer(tx, { id });
      await findOpenProject(tx, offer.projectId);
      const { count } = await tx.offerLine.updateMany({
        where: { id: lineId, offerId: id },
        data: {
          phase: body.phase,
          estimatedHours: body.estimated_hours,
          unitCost: body.unit_cost !== undefined ? round2(body.unit_cost) : undefined,
          sortOrder: body.sort_order,
          notes: body.notes,
        },
      });
      if (count === 0) throw notFound('Offer line not found');
      return tx.offerLine.findUniqueOrThrow({ where: { id: lineId } });
    });
    sendOk(res, serializeOfferLine(line));
  });

  router.delete(
    '/:id/lines/:lineId',
    requirePermission(SECTION.offers, 'delete'),
    async (req: Request, res: Response) => {
      const { id, lineId } = lineParamsSchema.parse(req.params);
      await prisma.$transaction(async (tx) => {
        const offer = await loadOffer(tx, { id });
        await findOpenProject(tx, offer.projectId);
        const { count } = await tx.offerLine.deleteMany({ where: { id: lineId, offerId: id } });
        if (count === 0) throw notFound('Offer line not found');
      });
      sendOk(res, { deleted: true });
    },
  );

  return router;
}
