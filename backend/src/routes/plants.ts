import { Router, type Request, type Response } from 'express';
import { PlantType } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializePlant } from '../lib/serializers';
import {
  idParamSchema,
  idSchema,
  latSchema,
  lngSchema,
  nameSchema,
  paramIdSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

const plantFields = {
  type: z.enum(PlantType),
  client_id: idSchema.nullable().optional(),
  name: nameSchema,
  address: textSchema(500).optional(),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  notes: textSchema().optional(),
};
const createSchema = z.strictObject(plantFields);
const updateSchema = z.strictObject({ ...plantFields, type: plantFields.type.optional(), name: nameSchema.optional() });

const listQuerySchema = z.object({ type: z.enum(PlantType).optional(), client_id: paramIdSchema.optional() });

export function createPlantsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  // Le sedi di tipo "cliente" appartengono a un cliente; le sedi aziendali no
  const assertPlantClient = async (type: PlantType, clientId: number | null) => {
    if (type === 'sede_aziendale') {
      if (clientId !== null) throw unprocessable('A company site cannot reference a client', 'INVALID_PLANT_CLIENT');
      return;
    }
    if (clientId === null) throw unprocessable('client_id is required for client plants', 'INVALID_PLANT_CLIENT');
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!client) throw unprocessable('client_id does not reference an existing client', 'INVALID_CLIENT');
  };

  const findPlant = async (id: number) => {
    const plant = await prisma.plant.findUnique({ where: { id } });
    if (!plant) throw notFound('Plant not found');
    return plant;
  };

  router.get('/', requirePermission(SECTION.plants, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const plants = await prisma.plant.findMany({
      where: { type: query.type, clientId: query.client_id },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, plants.map(serializePlant));
  });

  router.get('/:id', requirePermission(SECTION.plants, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, serializePlant(await findPlant(id)));
  });

  router.post('/', requirePermission(SECTION.plants, 'create'), async (req: Request, res: Response) => {
    const body = createSchema.parse(req.body);
    const clientId = body.client_id ?? null;
    await assertPlantClient(body.type, clientId);
    const plant = await prisma.plant.create({
      data: {
        type: body.type,
        clientId,
        name: body.name,
        address: body.address ?? null,
        lat: body.lat ?? null,
        lng: body.lng ?? null,
        notes: body.notes ?? null,
      },
    });
    sendOk(res, serializePlant(plant), 201);
  });

  router.put('/:id', requirePermission(SECTION.plants, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const current = await findPlant(id);
    const type = body.type ?? current.type;
    const clientId = body.client_id !== undefined ? body.client_id : current.clientId;
    await assertPlantClient(type, clientId);
    if (type !== current.type || clientId !== current.clientId) {
      const inUse = await prisma.task.count({ where: { plantId: id } });
      if (inUse > 0) {
        throw conflict('The plant is referenced by tasks: its type and client cannot change', 'PLANT_IN_USE');
      }
    }
    const plant = await prisma.plant.update({
      where: { id },
      data: {
        type: body.type,
        clientId: body.client_id,
        name: body.name,
        address: body.address,
        lat: body.lat,
        lng: body.lng,
        notes: body.notes,
      },
    });
    sendOk(res, serializePlant(plant));
  });

  router.delete('/:id', requirePermission(SECTION.plants, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findPlant(id);
    await prisma.plant.delete({ where: { id } });
    sendOk(res, { deleted: true });
  });

  return router;
}
