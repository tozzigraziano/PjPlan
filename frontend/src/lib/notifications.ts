import type { NotificationItem } from '../api/types';
import { hasMessage, type MessageKey, type Params, type Translate } from '../i18n';
import { formatDate } from './dates';

/** Tipi di notifica prodotti dal backend (il testo del server è in inglese: la UI lo localizza per tipo). */
export const NOTIFICATION_TYPES = [
  'mention',
  'leave_approved',
  'leave_rejected',
  'issue_assigned',
  'task_over_planned',
  'assignment_conflict',
  'app_updated',
  'bug_report',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationText {
  key: MessageKey;
  params: Params;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "2027-08-02 - 2027-08-06" o "2027-08-02" → periodo nella lingua dell'utente. */
function localizePeriod(period: string, lang: string): string {
  return period
    .split(' - ')
    .map((part) => (DATE_RE.test(part) ? formatDate(part, lang) : part))
    .join(' – ');
}

/**
 * Chiave di dizionario e parametri di una notifica, ricavati dal tipo e dal testo del server
 * (formati in backend/src/**). Se il testo non ha il formato atteso si ricade sul messaggio originale.
 */
export function describeNotification(
  notification: Pick<NotificationItem, 'type' | 'message'>,
  lang: string,
): NotificationText {
  const { type, message } = notification;
  const fallback: NotificationText = { key: 'notif.unknown', params: { message } };
  switch (type) {
    case 'mention': {
      const match = /^(.+?) mentioned you in a comment on "(.*)"$/s.exec(message);
      return match ? { key: 'notif.mention', params: { author: match[1], task: match[2] } } : fallback;
    }
    case 'leave_approved':
    case 'leave_rejected': {
      const match = /^Your (\S+) request \((.*)\) was (approved|rejected)$/s.exec(message);
      return match
        ? {
            key: type === 'leave_approved' ? 'notif.leave_approved' : 'notif.leave_rejected',
            params: { kind: match[1], period: localizePeriod(match[2], lang) },
          }
        : fallback;
    }
    case 'issue_assigned': {
      const match = /^You have been assigned the issue "(.*)"$/s.exec(message);
      return match ? { key: 'notif.issue_assigned', params: { title: match[1] } } : fallback;
    }
    case 'task_over_planned': {
      const match = /^Task "(.*)" exceeded its planned hours \(([\d.]+) logged of ([\d.]+) planned\)$/s.exec(message);
      return match
        ? { key: 'notif.task_over_planned', params: { task: match[1], logged: match[2], planned: match[3] } }
        : fallback;
    }
    case 'assignment_conflict': {
      const match = /^Assignment conflict on task "(.*?)":/s.exec(message);
      return match ? { key: 'notif.assignment_conflict', params: { task: match[1] } } : fallback;
    }
    case 'app_updated': {
      const match = /^Application updated to version (\S+)$/.exec(message);
      return match ? { key: 'notif.app_updated', params: { version: match[1] } } : fallback;
    }
    case 'bug_report': {
      const match = /^New bug report from (.+?): (.*)$/s.exec(message);
      return match ? { key: 'notif.bug_report', params: { reporter: match[1], title: match[2] } } : fallback;
    }
    default:
      return fallback;
  }
}

/** Testo localizzato completo della notifica (il tipo di richiesta ferie/permesso è tradotto a sua volta). */
export function notificationText(
  notification: Pick<NotificationItem, 'type' | 'message'>,
  lang: string,
  t: Translate,
): string {
  const { key, params } = describeNotification(notification, lang);
  const kind = params.kind;
  const localized =
    typeof kind === 'string' && hasMessage(`absenceType.${kind}`, lang) ? { ...params, kind: t(`absenceType.${kind}` as MessageKey).toLowerCase() } : params;
  return t(key, localized);
}

/** Percorsi interni a cui può rimandare una notifica (il link del server non viene mai seguito se esterno). */
const INTERNAL_LINK = /^\/(tasks\/\d+|projects\/\d+(\/[a-z-]+)?|leave-requests|whats-new|admin\/bug-reports)$/;

/** Destinazione nell'app di una notifica, oppure null se il link manca o non è interno/riconosciuto. */
export function notificationTarget(link: string | null | undefined): string | null {
  return link && INTERNAL_LINK.test(link) ? link : null;
}

export const unreadCount = (items: readonly Pick<NotificationItem, 'is_read'>[]): number =>
  items.filter((item) => !item.is_read).length;

/** Aggiunge in testa una notifica ricevuta (ignora i duplicati, es. dopo una riconnessione + ricarica). */
export function prependNotification(items: readonly NotificationItem[], incoming: NotificationItem, limit = 100): NotificationItem[] {
  if (items.some((item) => item.id === incoming.id)) return [...items];
  return [incoming, ...items].slice(0, limit);
}

export const markReadLocally = (items: readonly NotificationItem[], id: number): NotificationItem[] =>
  items.map((item) => (item.id === id ? { ...item, is_read: true } : item));

export const markAllReadLocally = (items: readonly NotificationItem[]): NotificationItem[] =>
  items.map((item) => (item.is_read ? item : { ...item, is_read: true }));

/** Etichetta del contatore sul badge della campanella ("99+" oltre il limite). */
export const badgeLabel = (count: number): string => (count > 99 ? '99+' : String(count));
