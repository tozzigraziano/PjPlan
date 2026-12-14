import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeClient, serializeClientAddress } from '../lib/serializers';
import { idParamSchema, latSchema, lngSchema, nameSchema, paramIdSchema, textSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

// contacts: JSON/Text (specifica, sezione 7) → testo libero, oggetto o lista
const contactsSchema = z
  .union([z.string().max(5000), z.record(z.string(), z.unknown()), z.array(z.unknown())])
  .nullable();

const clientFields = {
  name: nameSchema,
  contacts: contactsSchema.optional(),
  notes: textSchema().optional(),
};
const createClientSchema = z.strictObject(clientFields);
const updateClientSchema = z.strictObject({ ...clientFields, name: nameSchema.optional() });

const addressFields = {
  label: textSchema(200).optional(),
  address: z.string().trim().min(1).max(500),
  city: textSchema(200).optional(),
  postal_code: textSchema(20).optional(),
  province: textSchema(100).optional(),
  country: textSchema(100).optional(),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  notes: textSchema().optional(),
};
const createAddressSchema = z.strictObject(addressFields);
const updateAddressSchema = z.strictObject({ ...addressFields, address: addressFields.address.optional() });

const listQuerySchema = z.object({ q: z.string().trim().max(200).optional() });
const addressParamsSchema = z.object({ id: paramIdSchema, addressId: paramIdSchema });

const jsonValue = (value: unknown) =>
  value === undefined ? undefined : value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);

export function createClientsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findClient = async (id: number) => {
    const client = await prisma.client.findUnique({ where: { id } });
    if (!client) throw notFound('Client not found');
    return client;
  };

  const findAddress = async (clientId: number, addressId: number) => {
    const address = await prisma.clientAddress.findUnique({ where: { id: addressId } });
    if (!address || address.clientId !== clientId) throw notFound('Address not found');
    return address;
  };

  router.get('/', requirePermission(SECTION.clients, 'read'), async (req: Request, res: Response) => {
    const { q } = listQuerySchema.parse(req.query);
    const clients = await prisma.client.findMany({
      where: q ? { name: { contains: q, mode: 'insensitive' } } : undefined,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, clients.map(serializeClient));
  });

  router.get('/:id', requirePermission(SECTION.clients, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, serializeClient(await findClient(id)));
  });

  router.post('/', requirePermission(SECTION.clients, 'create'), async (req: Request, res: Response) => {
    const body = createClientSchema.parse(req.body);
    const client = await prisma.client.create({
      data: { name: body.name, contacts: jsonValue(body.contacts), notes: body.notes ?? null },
    });
    sendOk(res, serializeClient(client), 201);
  });

  router.put('/:id', requirePermission(SECTION.clients, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateClientSchema.parse(req.body);
    await findClient(id);
    const client = await prisma.client.update({
      where: { id },
      data: { name: body.name, contacts: jsonValue(body.contacts), notes: body.notes },
    });
    sendOk(res, serializeClient(client));
  });

  // Gli indirizzi sono eliminati in cascata; progetti, sedi e task restano (riferimento impostato a null)
  router.delete('/:id', requirePermission(SECTION.clients, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findClient(id);
    await prisma.client.delete({ where: { id } });
    sendOk(res, { deleted: true });
  });

  // --- Indirizzi del cliente (permessi della sezione clients) ---

  router.get('/:id/addresses', requirePermission(SECTION.clients, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findClient(id);
    const addresses = await prisma.clientAddress.findMany({ where: { clientId: id }, orderBy: { id: 'asc' } });
    sendOk(res, addresses.map(serializeClientAddress));
  });

  router.get(
    '/:id/addresses/:addressId',
    requirePermission(SECTION.clients, 'read'),
    async (req: Request, res: Response) => {
      const { id, addressId } = addressParamsSchema.parse(req.params);
      sendOk(res, serializeClientAddress(await findAddress(id, addressId)));
    },
  );

  router.post('/:id/addresses', requirePermission(SECTION.clients, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = createAddressSchema.parse(req.body);
    await findClient(id);
    const address = await prisma.clientAddress.create({
      data: {
        clientId: id,
        label: body.label ?? null,
        address: body.address,
        city: body.city ?? null,
        postalCode: body.postal_code ?? null,
        province: body.province ?? null,
        country: body.country ?? null,
        lat: body.lat ?? null,
        lng: body.lng ?? null,
        notes: body.notes ?? null,
      },
    });
    sendOk(res, serializeClientAddress(address), 201);
  });

  router.put(
    '/:id/addresses/:addressId',
    requirePermission(SECTION.clients, 'update'),
    async (req: Request, res: Response) => {
      const { id, addressId } = addressParamsSchema.parse(req.params);
      const body = updateAddressSchema.parse(req.body);
      await findAddress(id, addressId);
      const address = await prisma.clientAddress.update({
        where: { id: addressId },
        data: {
          label: body.label,
          address: body.address,
          city: body.city,
          postalCode: body.postal_code,
          province: body.province,
          country: body.country,
          lat: body.lat,
          lng: body.lng,
          notes: body.notes,
        },
      });
      sendOk(res, serializeClientAddress(address));
    },
  );

  router.delete(
    '/:id/addresses/:addressId',
    requirePermission(SECTION.clients, 'delete'),
    async (req: Request, res: Response) => {
      const { id, addressId } = addressParamsSchema.parse(req.params);
      await findAddress(id, addressId);
      await prisma.clientAddress.delete({ where: { id: addressId } });
      sendOk(res, { deleted: true });
    },
  );

  return router;
}
