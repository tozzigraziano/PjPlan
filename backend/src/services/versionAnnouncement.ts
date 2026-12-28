// All'avvio: se la versione in esecuzione e' piu' recente dell'ultima annunciata, notifica tutti gli utenti attivi.
import type { PrismaClient } from '@prisma/client';
import { logger } from '../lib/logger';
import { isNewerVersion, isSemver } from '../lib/semver';
import type { Notifier } from './notifier';

export const LAST_ANNOUNCED_VERSION_SETTING = 'last_announced_version';
export const APP_UPDATED_NOTIFICATION = 'app_updated';
export const WHATS_NEW_LINK = '/whats-new';

export type AnnouncementResult = 'skipped' | 'first-install' | 'announced' | 'unchanged' | 'error';

export interface AnnouncementDeps {
  prisma: PrismaClient;
  notifier: Notifier;
}

/**
 * Annuncia la versione corrente (APP_VERSION). Mai lancia: gli errori sono registrati e non impediscono l'avvio.
 * Prima installazione: salva la versione senza notificare. Versione uguale o minore (downgrade): nessuna azione.
 */
export async function announceVersion(
  deps: AnnouncementDeps,
  version: string | undefined = process.env.APP_VERSION?.trim(),
): Promise<AnnouncementResult> {
  try {
    if (!version || !isSemver(version)) return 'skipped';
    const { prisma, notifier } = deps;
    const row = await prisma.setting.findUnique({ where: { key: LAST_ANNOUNCED_VERSION_SETTING } });
    const stored = typeof row?.value === 'string' && isSemver(row.value) ? row.value : null;

    if (stored === null) {
      await prisma.setting.upsert({
        where: { key: LAST_ANNOUNCED_VERSION_SETTING },
        create: { key: LAST_ANNOUNCED_VERSION_SETTING, value: version },
        update: { value: version },
      });
      return 'first-install';
    }
    if (!isNewerVersion(version, stored)) return 'unchanged';

    const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true } });
    const created = await prisma.$transaction(async (tx) => {
      const notifications = await notifier.create(
        tx,
        users.map((user) => ({
          userId: user.id,
          type: APP_UPDATED_NOTIFICATION,
          message: `Application updated to version ${version}`,
          link: WHATS_NEW_LINK,
        })),
      );
      await tx.setting.update({ where: { key: LAST_ANNOUNCED_VERSION_SETTING }, data: { value: version } });
      return notifications;
    });
    notifier.publish(created);
    logger.info('Application update announced', { version, from_version: stored, recipients: created.length });
    return 'announced';
  } catch (error) {
    logger.warn('Cannot announce the application version', { error: error instanceof Error ? error.message : String(error) });
    return 'error';
  }
}
