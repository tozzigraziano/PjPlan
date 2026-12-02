import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { round2 } from '../lib/progress';
import { sendOk } from '../lib/response';
import { serializeOffer, serializeOfferLine } from '../lib/serializers';
import {
  hoursSchema,
  idParamSchema,
  nameSchema,
  paramIdSchema,
  sortOrderSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import type { Db } from '../services/calendar';
import { findOpenProject, findProject } from '../services/tasks';

const offerFields = { title: nameSchema, notes: textSchema(10_000).optional() };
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
    const offer = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      return tx.offer.create({ data: { projectId, title: body.title, notes: body.notes ?? null } });
    });
    sendOk(res, serializeOffer(offer, []), 201);
  });

  router.put('/:childId', requirePermission(SECTION.offers, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = offerChildParamsSchema.parse(req.params);
    const body = updateOfferSchema.parse(req.body);
    const offer = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.offer.updateMany({
        where: { id: childId, projectId },
        data: { title: body.title, notes: body.notes },
      });
      if (count === 0) throw notFound('Offer not found');
      return loadOffer(tx, { id: childId });
    });
    sendOk(res, serializeOffer(offer, offer.lines));
  });

  // Le righe dell'offerta sono eliminate in cascata
  router.delete('/:childId', requirePermission(SECTION.offers, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = offerChildParamsSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.offer.deleteMany({ where: { id: childId, projectId } });
      if (count === 0) throw notFound('Offer not found');
    });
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
