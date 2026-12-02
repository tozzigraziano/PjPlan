import { ApiError } from '../api/client';
import type { SlotIssue } from '../api/types';
import { hasMessage, tNow } from '../i18n';
import { toast } from '../stores/toast';

/** Messaggio localizzato di un errore API (codice noto → dizionario, altrimenti messaggio del server). */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'ACCOUNT_LOCKED' && error.retryAfter) {
      return tNow('error.ACCOUNT_LOCKED_RETRY', { minutes: Math.max(1, Math.ceil(error.retryAfter / 60)) });
    }
    const key = `error.${error.code}`;
    if (hasMessage(key)) return tNow(key);
    if (error.status === 403) return tNow('error.FORBIDDEN');
    if (error.status === 404) return tNow('error.NOT_FOUND');
    if (error.status >= 500) return tNow('error.SERVER');
    return error.message;
  }
  return tNow('error.UNKNOWN');
}

/**
 * Dettaglio sotto il messaggio localizzato: per le regole di dominio (422) le date coinvolte,
 * per gli errori di validazione il dettaglio tecnico dei campi.
 */
export function errorDetails(error: unknown): string[] | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.status === 422) {
    const dates = [...new Set(error.message.match(/\d{4}-\d{2}-\d{2}/g) ?? [])];
    return dates.length > 0 ? [tNow('error.datesDetail', { dates: dates.join(', ') })] : undefined;
  }
  if (error.code === 'VALIDATION_ERROR') return [error.message];
  return undefined;
}

export function notifyError(error: unknown): void {
  toast.error(errorMessage(error), errorDetails(error));
}

/** Testo localizzato di un avviso/errore di valutazione slot (data.warnings, check-conflicts). */
export function slotIssueMessage(issue: SlotIssue): string {
  const key = `slotIssue.${issue.code}`;
  if (!hasMessage(key)) return issue.message;
  const dates = issue.dates?.slice(0, 6).join(', ') ?? '';
  const more = issue.dates && issue.dates.length > 6 ? ` (+${issue.dates.length - 6})` : '';
  return tNow(key, { dates: dates + more, slots: issue.slot_ids?.join(', ') ?? '' });
}

export const isApiError = (error: unknown, code?: string): error is ApiError =>
  error instanceof ApiError && (code === undefined || error.code === code);
