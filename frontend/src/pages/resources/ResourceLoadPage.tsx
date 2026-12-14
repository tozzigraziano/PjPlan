import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Checkbox, EmptyState, ErrorState, Loading, PageHeader, ColorDot } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { formatDate, formatHours, isISODate, todayISO } from '../../lib/dates';
import { PLANNER_VIEWS, shiftAnchor, timelineRange, type PlannerView } from '../../lib/planner';
import { utilization, type LoadLevel } from '../../lib/resourceLoad';
import { useBoardData } from '../../stores/board';
import { resourceName, useLookup } from '../../stores/lookups';
import { useResourceLoadRows } from './useResourceLoadRows';

const LEVELS: LoadLevel[] = ['idle', 'low', 'mid', 'high', 'over'];

/**
 * Carico delle risorse: panoramica per periodo (giorno, settimana o mese) delle ore assegnate rispetto alle ore
 * disponibili, come mappa di calore. A differenza della Pianificazione non mostra né modifica i singoli slot: serve a
 * vedere a colpo d'occhio chi è libero o sovraccarico; cliccando una cella si apre la Pianificazione su quel periodo.
 */
export function ResourceLoadPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.resourceLoad') }]);
  const [params, setParams] = useSearchParams();
  const board = useBoardData();
  const resourceTypes = useLookup('resourceTypes') ?? [];
  const view = (PLANNER_VIEWS.includes(params.get('view') as PlannerView) ? params.get('view') : 'week') as PlannerView;
  const anchorParam = params.get('date') ?? '';
  const anchor = isISODate(anchorParam) ? anchorParam : todayISO();
  const typeId = params.get('type') ? Number(params.get('type')) : null;
  const department = params.get('department') ?? '';
  const projectId = params.get('project') ? Number(params.get('project')) : null;
  const showHidden = params.get('hidden') === '1';
  const overOnly = params.get('over') === '1';
  const data = board.data;

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  const range = useMemo(() => timelineRange(view, anchor), [view, anchor]);
  const departments = useMemo(() => [...new Set((data?.resources ?? []).map((r) => r.department).filter((d): d is string => !!d))].sort(), [data?.resources]);
  const resources = useMemo(
    () =>
      (data?.resources ?? []).filter(
        (resource) => (showHidden || !resource.hidden) && (typeId === null || resource.resource_type_id === typeId) && (department === '' || resource.department === department),
      ),
    [data?.resources, showHidden, typeId, department],
  );
  const slots = useMemo(() => {
    if (!data) return [];
    if (projectId === null) return data.slots;
    const taskIds = new Set(data.tasks.filter((task) => task.project_id === projectId).map((task) => task.id));
    return data.slots.filter((slot) => taskIds.has(slot.task_id));
  }, [data, projectId]);

  const { rows: allRows, loaded } = useResourceLoadRows(resources, slots, range, view);
  const rows = overOnly ? allRows.filter((row) => row.level === 'over' || row.overloadedDays > 0 || row.cells.some((cell) => cell.level === 'over')) : allRows;
  const h = (value: number) => formatHours(value, lang);
  const cellLabel = (start: string) =>
    view === 'day'
      ? formatDate(start, lang, { weekday: 'short', day: 'numeric', month: 'short' })
      : view === 'week'
        ? formatDate(start, lang, { day: 'numeric', month: 'short' })
        : formatDate(start, lang, { month: 'short', year: '2-digit' });
  const planningLink = (resourceId: number, date: string) => `/planning?view=${view}&date=${date}&resources=${resourceId}`;

  return (
    <section className="resource-load-page">
      <PageHeader title={t('nav.resourceLoad')} subtitle={t('load.subtitle')} />
      <div className="planner-toolbar" role="toolbar" aria-label={t('load.toolbar')}>
        <div className="segmented" role="group" aria-label={t('planner.view')}>
          {PLANNER_VIEWS.map((item) => (
            <button key={item} type="button" aria-pressed={view === item} className={view === item ? 'active' : undefined} onClick={() => setParam({ view: item === 'week' ? null : item })} data-testid={`load-view-${item}`}>
              {t(`planner.view_${item}`)}
            </button>
          ))}
        </div>
        <div className="date-nav">
          <button type="button" className="btn btn-sm" onClick={() => setParam({ date: shiftAnchor(view, anchor, -1) })} aria-label={t('planner.previous')}>
            <Icon name="chevron-left" />
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setParam({ date: null })}>
            {t('planner.today')}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setParam({ date: shiftAnchor(view, anchor, 1) })} aria-label={t('planner.next')}>
            <Icon name="chevron-right" />
          </button>
          <span className="range-label" aria-live="polite">
            {formatDate(range.start, lang)} – {formatDate(range.end, lang)}
          </span>
        </div>
        {resourceTypes.length > 0 && (
          <label className="inline-field">
            <span>{t('load.type')}</span>
            <select key={resourceTypes.length} value={typeId ?? ''} onChange={(e) => setParam({ type: e.target.value || null })}>
              <option value="">{t('common.all')}</option>
              {resourceTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {departments.length > 0 && (
          <label className="inline-field">
            <span>{t('load.department')}</span>
            <select key={departments.length} value={department} onChange={(e) => setParam({ department: e.target.value || null })}>
              <option value="">{t('common.all')}</option>
              {departments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={projectId ?? ''} onChange={(e) => setParam({ project: e.target.value || null })}>
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <Checkbox label={t('load.overOnly')} checked={overOnly} onChange={(value) => setParam({ over: value ? '1' : null })} />
        <Checkbox label={t('planner.showHidden')} checked={showHidden} onChange={(value) => setParam({ hidden: value ? '1' : null })} />
        <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
          <Icon name="refresh" />
        </button>
      </div>

      <ul className="legend" aria-label={t('planner.legend')}>
        {LEVELS.map((level) => (
          <li key={level}>
            <span className={`swatch heat-${level}`} /> {t(`load.level.${level}`)}
          </li>
        ))}
      </ul>

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data || !loaded ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState>{overOnly ? t('load.noOver') : t('planner.noResources')}</EmptyState>
      ) : (
        <div className="table-wrap heat-wrap">
          <table className="heat-table" data-testid="load-table">
            <caption className="visually-hidden">{t('load.caption')}</caption>
            <thead>
              <tr>
                <th scope="col" className="heat-resource">
                  {t('nav.resources')}
                </th>
                {rows[0].cells.map((cell) => (
                  <th key={cell.start} scope="col" className="heat-col">
                    {cellLabel(cell.start)}
                  </th>
                ))}
                <th scope="col" className="heat-total">
                  {t('load.total')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.resource.id} data-testid={`load-row-${row.resource.id}`}>
                  <th scope="row" className="heat-resource">
                    <Link to={`/resources/${row.resource.id}`}>
                      <ColorDot color={row.resource.color} /> {resourceName(row.resource)}
                    </Link>
                    {row.overloadedDays > 0 && <span className="badge badge-danger">{t('load.overloadedDays', { count: row.overloadedDays })}</span>}
                  </th>
                  {row.cells.map((cell) => {
                    const pct = utilization(cell.allocated, cell.available);
                    const text = `${h(cell.allocated)} / ${h(cell.available)} h${cell.overtime > 0 ? ` (${t('load.overtimeNote', { hours: h(cell.overtime) })})` : ''}`;
                    return (
                      <td key={cell.start} className={`heat-cell heat-${cell.level}`} data-testid={`load-cell-${row.resource.id}-${cell.start}`}>
                        <Link
                          to={planningLink(row.resource.id, cell.start)}
                          title={`${t('load.cellTitle', { name: resourceName(row.resource), start: formatDate(cell.start, lang), end: formatDate(cell.end, lang) })}: ${text}`}
                          aria-label={`${resourceName(row.resource)}, ${formatDate(cell.start, lang)} – ${formatDate(cell.end, lang)}: ${text}, ${t(`load.level.${cell.level}`)}`}
                        >
                          <span className="heat-value">{h(cell.allocated)}</span>
                          <span className="heat-capacity">/{h(cell.available)}</span>
                          {Number.isFinite(pct) && pct > 0 && <span className="heat-pct">{Math.round(pct)}%</span>}
                        </Link>
                      </td>
                    );
                  })}
                  <td className={`heat-total heat-${row.level}`} data-testid={`load-total-${row.resource.id}`}>
                    <strong>{h(row.allocated)}</strong>/{h(row.available)} h
                    {row.overtime > 0 && <span className="overtime-note" title={t('load.overtimeNote', { hours: h(row.overtime) })}> +{h(row.overtime)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
