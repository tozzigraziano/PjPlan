// Segnalazioni di bug (feedback 52): cartella e verifica degli screenshot, serializzazione, notifica agli admin.
import type { BugReport, Prisma } from '@prisma/client';
import { UserRole } from '@prisma/client';
import { open, rename } from 'node:fs/promises';
import path from 'node:path';
import type { Env } from '../config/env';
import {
  BUG_REPORT_DIRNAME,
  SCREENSHOT_EXTENSIONS,
  SNIFF_BYTES,
  TEMP_SUFFIX,
  detectScreenshotMime,
  type ScreenshotMime,
} from '../lib/bugReportFiles';
import { unprocessable } from '../lib/errors';
import type { Db } from './calendar';
import { getAttachmentSettings } from './attachmentStorage';
import type { Notifier } from './notifier';

export type BugReportWithReporter = Prisma.BugReportGetPayload<{ include: { reporter: { select: { id: true; email: true } } } }>;

export const bugReportInclude = { reporter: { select: { id: true, email: true } } } satisfies Prisma.BugReportInclude;

/** Cartella degli screenshot: sottocartella dedicata della cartella dei file allegati (rispetta ATTACHMENTS_DIR e il setting). */
export async function getScreenshotDir(db: Db, env: Pick<Env, 'ATTACHMENTS_DIR'>): Promise<string> {
  return path.join((await getAttachmentSettings(db, env)).storageDir, BUG_REPORT_DIRNAME);
}

export interface StoredScreenshot {
  path: string;
  mime: ScreenshotMime;
  size: number;
}

/**
 * Verifica un file appena caricato (nome temporaneo) leggendone i magic bytes e lo rinomina in `<uuid>.<ext>` secondo il
 * formato reale. Se il formato non è ammesso o non coincide con il mime dichiarato, 422 `INVALID_SCREENSHOT`
 * (il file temporaneo resta: lo rimuove il chiamante).
 */
export async function finalizeScreenshot(file: { path: string; size: number; mimetype: string }): Promise<StoredScreenshot> {
  const handle = await open(file.path, 'r');
  let head: Buffer;
  try {
    head = Buffer.alloc(SNIFF_BYTES);
    const { bytesRead } = await handle.read(head, 0, SNIFF_BYTES, 0);
    head = head.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
  const mime = detectScreenshotMime(head);
  if (mime === null || file.mimetype !== mime) {
    throw unprocessable('The screenshot must be a PNG, JPEG or WebP image', 'INVALID_SCREENSHOT');
  }
  const target = file.path.endsWith(TEMP_SUFFIX)
    ? `${file.path.slice(0, -TEMP_SUFFIX.length)}.${SCREENSHOT_EXTENSIONS[mime]}`
    : file.path;
  await rename(file.path, target);
  return { path: target, mime, size: file.size };
}

export function serializeBugReport(report: BugReportWithReporter, withContext = false) {
  return {
    id: report.id,
    reporter_user_id: report.reporterUserId,
    reporter_email: report.reporter?.email ?? null,
    title: report.title,
    description: report.description,
    page_url: report.pageUrl,
    page_title: report.pageTitle,
    status: report.status,
    // screenshot_path non è mai esposto: il file si scarica da screenshot_url
    has_screenshot: report.screenshotPath !== null,
    screenshot_mime: report.screenshotMime,
    screenshot_size: report.screenshotSize,
    screenshot_url: report.screenshotPath !== null ? `/bug-reports/${report.id}/screenshot` : null,
    ...(withContext ? { context: report.context ?? null } : {}),
    created_at: report.createdAt,
    updated_at: report.updatedAt,
    closed_at: report.closedAt,
  };
}

/** Salva (nella transazione del chiamante) una notifica `bug_report` per ogni admin attivo. */
export async function notifyAdmins(db: Db, notifier: Notifier, report: BugReport, reporterEmail: string) {
  const admins = await db.user.findMany({ where: { role: UserRole.admin, isActive: true }, select: { id: true } });
  return notifier.create(
    db,
    admins.map((admin) => ({
      userId: admin.id,
      type: 'bug_report',
      message: `New bug report from ${reporterEmail}: ${report.title}`,
      link: '/admin/bug-reports',
    })),
  );
}
