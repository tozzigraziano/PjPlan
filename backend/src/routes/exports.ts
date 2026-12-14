import { Router, type Request, type RequestHandler, type Response } from 'express';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { addDays, daysBetweenInclusive, toDbDate, toISODate } from '../lib/dates';
import { unprocessable } from '../lib/errors';
import { toCsv, type CsvValue } from '../lib/csv';
import { SECTION } from '../lib/permissions';
import { renderPdf } from '../lib/pdf';
import { renderHtml, renderMarkdown, type ReportLang } from '../lib/report';
import { sendOk } from '../lib/response';
import { assertResourceInScope, scopedResourceId } from '../lib/scope';
import { dateSchema, idParamSchema, paramIdSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  PROJECT_SECTIONS,
  RESOURCE_SECTIONS,
  TASK_SECTIONS,
  buildProjectReport,
  buildResourceReport,
  buildTaskReport,
  defaultResourceRange,
  type BuiltReport,
} from '../services/reports';

const langSchema = z.enum(['it', 'en']).default('it');

/** `sections` = elenco separato da virgole; se assente sono inclusi tutti i contenuti disponibili. */
function sectionsSchema<const S extends readonly [string, ...string[]]>(allowed: S) {
  return z
    .string()
    .optional()
    .transform((value) =>
      value === undefined
        ? [...allowed]
        : value
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
    )
    .pipe(z.array(z.enum(allowed)).min(1));
}

const projectQuerySchema = z.object({ sections: sectionsSchema(PROJECT_SECTIONS), lang: langSchema });
const taskQuerySchema = z.object({ sections: sectionsSchema(TASK_SECTIONS), lang: langSchema });
const resourceQuerySchema = z.object({
  sections: sectionsSchema(RESOURCE_SECTIONS),
  lang: langSchema,
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

const MAX_RESOURCE_RANGE_DAYS = 731;

const safeFileName = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'export';

function sendPdf(res: Response, fileName: string, buffer: Buffer): void {
  res
    .status(200)
    .type('application/pdf')
    .set('Content-Disposition', `attachment; filename="${safeFileName(fileName)}.pdf"`)
    .send(buffer);
}

const emailPayload = (built: BuiltReport) => ({
  subject: built.subject,
  recipients: built.recipients,
  html: renderHtml(built.report),
});

/**
 * Export di risorse, progetti e task (permesso `export` della sezione). Per ognuno:
 *  - /export/pdf    → application/pdf
 *  - /export/email  → { subject, recipients, html } per preparare l'email (clipboard + mailto fatti dal frontend)
 *  - /projects/:id/export/markdown → text/markdown
 * `sections` seleziona i contenuti, `lang` (it|en) la lingua delle etichette.
 */
export function createExportsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const guard = (key: string): RequestHandler[] => [authenticate, requirePermission(key, 'export')];

  const resourceReport = async (req: Request): Promise<BuiltReport & { id: number; lang: ReportLang }> => {
    const { id } = idParamSchema.parse(req.params);
    const query = resourceQuerySchema.parse(req.query);
    assertResourceInScope(req, id);
    const from = query.from ?? defaultResourceRange().from;
    const range = { from, to: query.to ?? addDays(from, 89) };
    if (range.from > range.to) throw unprocessable('from must be on or before to', 'INVALID_DATE_RANGE');
    if (daysBetweenInclusive(range.from, range.to) > MAX_RESOURCE_RANGE_DAYS) {
      throw unprocessable(`The range cannot exceed ${MAX_RESOURCE_RANGE_DAYS} days`, 'RANGE_TOO_LONG');
    }
    return { id, lang: query.lang, ...(await buildResourceReport(prisma, id, range, query.sections, query.lang)) };
  };

  router.get('/resources/:id/export/pdf', ...guard(SECTION.resources), async (req: Request, res: Response) => {
    const built = await resourceReport(req);
    sendPdf(res, `resource-${built.id}`, await renderPdf(built.report, built.lang));
  });

  router.get('/resources/:id/export/email', ...guard(SECTION.resources), async (req: Request, res: Response) => {
    sendOk(res, emailPayload(await resourceReport(req)));
  });

  const projectReport = async (req: Request) => {
    const { id } = idParamSchema.parse(req.params);
    const query = projectQuerySchema.parse(req.query);
    return { id, lang: query.lang, ...(await buildProjectReport(prisma, id, query.sections, query.lang)) };
  };

  router.get('/projects/:id/export/pdf', ...guard(SECTION.projects), async (req: Request, res: Response) => {
    const built = await projectReport(req);
    sendPdf(res, `project-${built.id}`, await renderPdf(built.report, built.lang));
  });

  router.get('/projects/:id/export/markdown', ...guard(SECTION.projects), async (req: Request, res: Response) => {
    const built = await projectReport(req);
    res
      .status(200)
      .type('text/markdown; charset=utf-8')
      .set('Content-Disposition', `attachment; filename="project-${built.id}.md"`)
      .send(renderMarkdown(built.report));
  });

  router.get('/projects/:id/export/email', ...guard(SECTION.projects), async (req: Request, res: Response) => {
    sendOk(res, emailPayload(await projectReport(req)));
  });

  const taskReport = async (req: Request) => {
    const { id } = idParamSchema.parse(req.params);
    const query = taskQuerySchema.parse(req.query);
    return { id, lang: query.lang, ...(await buildTaskReport(prisma, id, query.sections, query.lang)) };
  };

  router.get('/tasks/:id/export/pdf', ...guard(SECTION.tasks), async (req: Request, res: Response) => {
    const built = await taskReport(req);
    sendPdf(res, `task-${built.id}`, await renderPdf(built.report, built.lang));
  });

  router.get('/tasks/:id/export/email', ...guard(SECTION.tasks), async (req: Request, res: Response) => {
    sendOk(res, emailPayload(await taskReport(req)));
  });

  return router;
}

const slotsQuerySchema = z.object({
  format: z.enum(['csv', 'xlsx']).default('csv'),
  resource_id: paramIdSchema.optional(),
  project_id: paramIdSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

export const SLOT_EXPORT_COLUMNS = [
  'slot_id',
  'project_id',
  'project',
  'task_id',
  'task',
  'resource_id',
  'resource',
  'start_date',
  'end_date',
  'allocated_hours',
  'load_pct',
  'overtime_hours_per_day',
  'allow_saturday',
  'allow_sunday',
  'allow_holidays',
  'notes',
];

/** GET /slots/export?format=csv|xlsx&resource_id=&project_id=&from=&to= (slot che si sovrappongono a [from, to]). */
export function createSlotsExportRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.get(
    '/export',
    authenticate,
    requirePermission(SECTION.allocationSlots, 'export'),
    async (req: Request, res: Response) => {
      const query = slotsQuerySchema.parse(req.query);
      if (query.from && query.to && query.from > query.to) {
        throw unprocessable('from must be on or before to', 'INVALID_DATE_RANGE');
      }
      const slots = await prisma.allocationSlot.findMany({
        where: {
          resourceId: scopedResourceId(req) ?? query.resource_id,
          task: query.project_id !== undefined ? { projectId: query.project_id } : undefined,
          ...(query.to ? { startDate: { lte: toDbDate(query.to) } } : {}),
          ...(query.from ? { endDate: { gte: toDbDate(query.from) } } : {}),
        },
        include: {
          task: { select: { name: true, projectId: true, project: { select: { name: true } } } },
          resource: { select: { firstName: true, lastName: true } },
        },
        orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
      });
      const rows: CsvValue[][] = slots.map((slot) => [
        slot.id,
        slot.task.projectId,
        slot.task.project.name,
        slot.taskId,
        slot.task.name,
        slot.resourceId,
        `${slot.resource.firstName} ${slot.resource.lastName}`,
        toISODate(slot.startDate),
        toISODate(slot.endDate),
        slot.allocatedHours,
        slot.loadPct,
        slot.overtimeHoursPerDay,
        slot.allowSaturday,
        slot.allowSunday,
        slot.allowHolidays,
        slot.notes,
      ]);

      if (query.format === 'csv') {
        res
          .status(200)
          .type('text/csv; charset=utf-8')
          .set('Content-Disposition', 'attachment; filename="allocation-slots.csv"')
          .send(toCsv(SLOT_EXPORT_COLUMNS, rows));
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Slots');
      sheet.columns = SLOT_EXPORT_COLUMNS.map((column) => ({
        header: column,
        key: column,
        width: Math.max(12, column.length + 2),
      }));
      sheet.getRow(1).font = { bold: true };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.addRows(rows);
      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      res
        .status(200)
        .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .set('Content-Disposition', 'attachment; filename="allocation-slots.xlsx"')
        .send(buffer);
    },
  );

  return router;
}
