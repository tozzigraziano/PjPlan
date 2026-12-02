import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { notFound, unprocessable } from '../lib/errors';
import { SUPPORTED_COUNTRIES, nationalHolidays } from '../lib/holidays';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeLocalHoliday } from '../lib/serializers';
import { countryCodeSchema, dateSchema, idParamSchema, idSchema, nameSchema, paramIdSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { getDefaultCountry } from '../services/calendar';

const yearSchema = z.coerce.number().int().min(1900).max(2200);

const nationalParamsSchema = z.object({ year: yearSchema });
const nationalQuerySchema = z.object({ country: countryCodeSchema.optional() });

const localFields = {
  country_code: countryCodeSchema.nullable().optional(),
  plant_id: idSchema.nullable().optional(),
  date: dateSchema,
  name: nameSchema,
};
const createLocalSchema = z.strictObject(localFields);
const updateLocalSchema = z.strictObject({ ...localFields, date: dateSchema.optional(), name: nameSchema.optional() });

const localQuerySchema = z.object({
  year: yearSchema.optional(),
  country_code: countryCodeSchema.optional(),
  plant_id: paramIdSchema.optional(),
});

export function createHolidaysRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const assertPlant = async (plantId: number | null | undefined) => {
    if (plantId == null) return;
    const plant = await prisma.plant.findUnique({ where: { id: plantId }, select: { id: true } });
    if (!plant) throw unprocessable('plant_id does not reference an existing plant', 'INVALID_PLANT');
  };

  // Festività nazionali calcolate (non salvate): paese da ?country, altrimenti il paese di default
  router.get('/national/:year', requirePermission(SECTION.holidays, 'read'), async (req: Request, res: Response) => {
    const { year } = nationalParamsSchema.parse(req.params);
    const query = nationalQuerySchema.parse(req.query);
    const country = query.country ?? (await getDefaultCountry(prisma, env));
    const holidays = nationalHolidays(country, year);
    if (!holidays) {
      throw unprocessable(
        `National holidays are not available for "${country}" (supported: ${SUPPORTED_COUNTRIES.join(', ')})`,
        'UNSUPPORTED_COUNTRY',
      );
    }
    sendOk(res, { country, year, holidays });
  });

  router.get('/local', requirePermission(SECTION.holidays, 'read'), async (req: Request, res: Response) => {
    const query = localQuerySchema.parse(req.query);
    const holidays = await prisma.localHoliday.findMany({
      where: {
        countryCode: query.country_code,
        plantId: query.plant_id,
        ...(query.year
          ? { date: { gte: toDbDate(`${query.year}-01-01`), lte: toDbDate(`${query.year}-12-31`) } }
          : {}),
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, holidays.map(serializeLocalHoliday));
  });

  router.get('/local/:id', requirePermission(SECTION.holidays, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const holiday = await prisma.localHoliday.findUnique({ where: { id } });
    if (!holiday) throw notFound('Holiday not found');
    sendOk(res, serializeLocalHoliday(holiday));
  });

  router.post('/local', requirePermission(SECTION.holidays, 'create'), async (req: Request, res: Response) => {
    const body = createLocalSchema.parse(req.body);
    await assertPlant(body.plant_id);
    const holiday = await prisma.localHoliday.create({
      data: {
        countryCode: body.country_code ?? null,
        plantId: body.plant_id ?? null,
        date: toDbDate(body.date),
        name: body.name,
      },
    });
    sendOk(res, serializeLocalHoliday(holiday), 201);
  });

  router.put('/local/:id', requirePermission(SECTION.holidays, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateLocalSchema.parse(req.body);
    const current = await prisma.localHoliday.findUnique({ where: { id }, select: { id: true } });
    if (!current) throw notFound('Holiday not found');
    await assertPlant(body.plant_id);
    const holiday = await prisma.localHoliday.update({
      where: { id },
      data: {
        countryCode: body.country_code,
        plantId: body.plant_id,
        date: body.date !== undefined ? toDbDate(body.date) : undefined,
        name: body.name,
      },
    });
    sendOk(res, serializeLocalHoliday(holiday));
  });

  router.delete('/local/:id', requirePermission(SECTION.holidays, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { count } = await prisma.localHoliday.deleteMany({ where: { id } });
    if (count === 0) throw notFound('Holiday not found');
    sendOk(res, { deleted: true });
  });

  return router;
}
