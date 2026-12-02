import { useI18n } from '../../i18n';
import type { ISODate } from '../../api/types';
import { formatDate, isoWeek } from '../../lib/dates';
import type { GanttZoom } from '../../lib/gantt';
import type { GroupKind } from '../../lib/planner';

/** Etichetta di un gruppo di intestazione (giorno, settimana, mese) secondo lo zoom del Gantt. */
export function useHeaderLabel(zoom: GanttZoom) {
  const { t, lang } = useI18n();
  const locale = lang === 'it' ? 'it-IT' : 'en-GB';
  return (kind: GroupKind, start: ISODate, span: number): string => {
    if (kind === 'day') return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${start}T00:00:00Z`));
    if (kind === 'week') {
      return span >= 3 || zoom === 'day' ? `${t('planner.weekShort')}${isoWeek(start)}${zoom === 'day' ? ` · ${formatDate(start, lang, { day: 'numeric', month: 'short' })}` : ''}` : '';
    }
    return span >= 10 ? formatDate(start, lang, { month: zoom === 'month' ? 'short' : 'long', year: 'numeric' }) : '';
  };
}
