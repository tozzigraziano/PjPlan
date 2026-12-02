import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { meetingsApi, projectsApi } from '../../api/endpoints';
import type { Meeting, Milestone } from '../../api/types';
import { Checkbox, EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import {
  buildCalendarItems,
  CALENDAR_TYPES,
  filterCalendarItems,
  groupByDay,
  monthGrid,
  type CalendarItem,
  type CalendarItemType,
} from '../../lib/calendarView';
import { addMonths, formatDate, isISODate, startOfMonth, todayISO } from '../../lib/dates';
import { SECTION } from '../../lib/permissions';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { resourceName } from '../../stores/lookups';
import { useCalendarData } from '../planning/usePlanningData';

const MAX_CHIPS = 3;
const CONCURRENCY = 6;

/**
 * Calendario controlli (interpretazione): calendario mensile interattivo che riunisce le date da controllare già
 * presenti nei dati — scadenze dei task, milestone, riunioni (anche ricorrenti settimanali), assenze approvate,
 * blocchi trasferte e festività — con filtri per tipo, progetto e risorsa. Un clic su una voce apre l'entità collegata.
 */
export function CalendarPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.calendar') }]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const board = useBoardData();
  const canMilestones = useCan(SECTION.milestones);
  const canMeetings = useCan(SECTION.meetings);
  const today = todayISO();
  const monthParam = params.get('month') ?? '';
  const month = isISODate(`${monthParam}-01`) ? `${monthParam}-01` : startOfMonth(today);
  const selectedParam = params.get('day') ?? '';
  const grid = useMemo(() => monthGrid(month), [month]);
  const selected = isISODate(selectedParam) && selectedParam >= grid.start && selectedParam <= grid.end ? selectedParam : null;
  const projectId = params.get('project') ? Number(params.get('project')) : null;
  const resourceId = params.get('resource') ? Number(params.get('resource')) : null;
  const typesParam = params.get('types');
  const types = useMemo(
    () => new Set<CalendarItemType>(typesParam === null ? CALENDAR_TYPES : CALENDAR_TYPES.filter((type) => typesParam.split(',').includes(type))),
    [typesParam],
  );
  const data = board.data;

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  const projectKey = (data?.projects ?? []).map((project) => project.id).join(',');
  const milestones = useAsync(
    async () => (canMilestones && data ? (await mapLimit(data.projects, CONCURRENCY, (project) => projectsApi.milestones(project.id).catch((): Milestone[] => []))).flat() : []),
    [canMilestones, projectKey],
  );
  const meetings = useAsync(async () => (canMeetings ? await meetingsApi.listAll().catch((): Meeting[] => []) : []), [canMeetings]);
  const resourceIds = useMemo(() => (data?.resources ?? []).map((resource) => resource.id), [data?.resources]);
  const calendarData = useCalendarData(resourceIds, grid.start, grid.end);

  const items = useMemo(() => {
    if (!data) return [];
    const all = buildCalendarItems(
      {
        tasks: data.tasks,
        projects: data.projects,
        slots: data.slots,
        milestones: milestones.data ?? [],
        meetings: meetings.data ?? [],
        resources: data.resources,
        absences: [...calendarData.availability.values()].flatMap((entry) => entry.absences),
        travelBlocks: [...calendarData.availability.values()].flatMap((entry) => entry.travelBlocks),
        holidays: calendarData.holidays,
      },
      { start: grid.start, end: grid.end },
    );
    return filterCalendarItems(all, { types, projectId, resourceId });
  }, [data, milestones.data, meetings.data, calendarData, grid.start, grid.end, types, projectId, resourceId]);
  const byDay = useMemo(() => groupByDay(items), [items]);
  const selectedItems = selected ? (byDay.get(selected) ?? []) : [];

  const weekdays = useMemo(
    () => grid.weeks[0].map((date) => formatDate(date, lang, { weekday: 'short' })),
    [grid.weeks, lang],
  );
  const toggleType = (type: CalendarItemType, checked: boolean) => {
    const next = new Set(types);
    if (checked) next.add(type);
    else next.delete(type);
    setParam({ types: next.size === CALENDAR_TYPES.length ? null : [...next].join(',') || 'none' });
  };
  const open = (item: CalendarItem) => {
    if (item.to) navigate(item.to);
    else setParam({ day: item.date });
  };

  return (
    <section className="calendar-page">
      <PageHeader title={t('nav.calendar')} subtitle={t('calendar.subtitle')} />
      <div className="planner-toolbar" role="toolbar" aria-label={t('calendar.toolbar')}>
        <div className="date-nav">
          <button type="button" className="btn btn-sm" onClick={() => setParam({ month: addMonths(month, -1).slice(0, 7), day: null })} aria-label={t('calendar.previous')} data-testid="calendar-prev">
            <Icon name="chevron-left" />
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setParam({ month: null, day: null })}>
            {t('planner.today')}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setParam({ month: addMonths(month, 1).slice(0, 7), day: null })} aria-label={t('calendar.next')} data-testid="calendar-next">
            <Icon name="chevron-right" />
          </button>
          <strong className="range-label" aria-live="polite" data-testid="calendar-month">
            {formatDate(month, lang, { month: 'long', year: 'numeric' })}
          </strong>
        </div>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={projectId ?? ''} onChange={(e) => setParam({ project: e.target.value || null })} data-testid="calendar-project">
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        {(data?.resources.length ?? 0) > 0 && (
          <label className="inline-field">
            <span>{t('nav.resources')}</span>
            <select key={data?.resources.length ?? 0} value={resourceId ?? ''} onChange={(e) => setParam({ resource: e.target.value || null })} data-testid="calendar-resource">
              <option value="">{t('common.all')}</option>
              {(data?.resources ?? []).map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resourceName(resource)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
          <Icon name="refresh" />
        </button>
      </div>
      <fieldset className="calendar-types">
        <legend className="visually-hidden">{t('calendar.types')}</legend>
        {CALENDAR_TYPES.map((type) => (
          <span key={type} className={`cal-type cal-type-${type}`}>
            <Checkbox label={t(`calendar.type.${type}`)} checked={types.has(type)} onChange={(checked) => toggleType(type, checked)} />
          </span>
        ))}
      </fieldset>

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="table-wrap calendar-wrap">
            <table className="calendar-table" data-testid="calendar-grid">
              <caption className="visually-hidden">{formatDate(month, lang, { month: 'long', year: 'numeric' })}</caption>
              <thead>
                <tr>
                  {weekdays.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.weeks.map((week) => (
                  <tr key={week[0]}>
                    {week.map((date) => {
                      const list = byDay.get(date) ?? [];
                      const inMonth = date.slice(0, 7) === month.slice(0, 7);
                      const cls = ['cal-cell', inMonth ? '' : 'outside', date === today ? 'is-today' : '', date === selected ? 'is-selected' : ''].join(' ');
                      return (
                        <td key={date} className={cls} data-date={date} data-testid={`cal-day-${date}`}>
                          <button type="button" className="cal-day-number" onClick={() => setParam({ day: date })} aria-pressed={date === selected} aria-label={`${formatDate(date, lang, { dateStyle: 'full' })}${list.length ? ` – ${t('calendar.itemCount', { count: list.length })}` : ''}`}>
                            {Number(date.slice(8))}
                          </button>
                          <ul className="cal-items">
                            {list.slice(0, MAX_CHIPS).map((item) => (
                              <li key={item.key}>
                                <button type="button" className={`cal-chip cal-type-${item.type}${item.done ? ' done' : ''}`} onClick={() => open(item)} title={`${t(`calendar.type.${item.type}`)}: ${item.title}${item.detail ? ` (${item.detail})` : ''}`}>
                                  {item.title}
                                </button>
                              </li>
                            ))}
                            {list.length > MAX_CHIPS && (
                              <li>
                                <button type="button" className="cal-more" onClick={() => setParam({ day: date })}>
                                  {t('calendar.more', { count: list.length - MAX_CHIPS })}
                                </button>
                              </li>
                            )}
                          </ul>
                          {list.length > 0 && <span className="cal-count" aria-hidden="true">{list.length}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="card day-panel" aria-live="polite" data-testid="calendar-day-panel">
            {selected ? (
              <>
                <h2>{formatDate(selected, lang, { dateStyle: 'full' })}</h2>
                {selectedItems.length === 0 ? (
                  <p className="text-muted">{t('calendar.noItems')}</p>
                ) : (
                  <ul className="day-list">
                    {selectedItems.map((item) => (
                      <li key={item.key}>
                        <span className={`cal-badge cal-type-${item.type}`}>{t(`calendar.type.${item.type}`)}</span>{' '}
                        {item.to ? <Link to={item.to}>{item.title}</Link> : <span>{item.title}</span>}
                        {item.detail && <span className="text-muted text-small"> · {item.detail}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <EmptyState>{t('calendar.selectDay')}</EmptyState>
            )}
          </section>
        </>
      )}
    </section>
  );
}
