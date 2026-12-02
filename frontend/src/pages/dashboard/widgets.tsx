import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { utilsApi } from '../../api/endpoints';
import type { Project, Resource, Slot, Task, TaskStatus } from '../../api/types';
import { TASK_STATUSES } from '../../api/types';
import { ChartCanvas } from '../../components/ChartCanvas';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Loading } from '../../components/ui';
import { useI18n } from '../../i18n';
import { ALERT_GROUP_ORDER, countsByGroup, countWarnings, DEFAULT_DAYS_AHEAD } from '../../lib/alerts';
import { addDays, formatDate, formatHours, todayISO } from '../../lib/dates';
import { hoursTotals, overPlannedTasks, projectStatusCounts, sortTasks, tasksByStatus, upcomingDeadlines, type TaskSort } from '../../lib/dashboard';
import { utilization } from '../../lib/resourceLoad';
import { useAsync } from '../../lib/useAsync';
import { resourceName } from '../../stores/lookups';
import { useResourceLoadRows } from '../resources/useResourceLoadRows';

const LIST_LIMIT = 6;
export const DEADLINE_DAYS = 14;
const LOAD_WEEKS = 4;
const LOAD_RESOURCES = 8;

/** Contenitore di un widget: titolo come intestazione di sezione per la navigazione con screen reader. */
export function Widget({ id, title, children, wide = false }: { id: string; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={wide ? 'widget widget-wide' : 'widget'} aria-labelledby={`widget-${id}`} data-testid={`widget-${id}`}>
      <h2 id={`widget-${id}`}>{title}</h2>
      {children}
    </section>
  );
}

interface LegendEntry {
  label: string;
  value: string | number;
  color: string;
}

function ChartLegend({ entries }: { entries: LegendEntry[] }) {
  return (
    <ul className="chart-legend">
      {entries.map((entry) => (
        <li key={entry.label}>
          <span className="legend-swatch" style={{ background: `var(${entry.color})` }} aria-hidden="true" />
          <span>{entry.label}</span>
          <strong>{entry.value}</strong>
        </li>
      ))}
    </ul>
  );
}

const STATUS_COLOR: Record<TaskStatus, string> = {
  open: '--chart-open',
  in_progress: '--chart-in-progress',
  completed: '--chart-completed',
  paused: '--chart-paused',
  cancelled: '--chart-cancelled',
};

export function ProjectsWidget({ projects }: { projects: readonly Project[] }) {
  const { t } = useI18n();
  const { open, closed } = projectStatusCounts(projects);
  const entries: LegendEntry[] = [
    { label: t('projectStatus.open'), value: open, color: '--chart-completed' },
    { label: t('projectStatus.closed'), value: closed, color: '--chart-cancelled' },
  ];
  return (
    <Widget id="projects" title={t('dash.widget.projects')}>
      {projects.length === 0 ? (
        <EmptyState>{t('dash.noProjects')}</EmptyState>
      ) : (
        <div className="widget-chart-row">
          <ChartCanvas
            kind="doughnut"
            labels={entries.map((e) => e.label)}
            series={[{ label: t('dash.widget.projects'), data: [open, closed], color: entries.map((e) => e.color) }]}
            ariaLabel={t('dash.projectsAria', { open, closed })}
            height={170}
            testId="chart-projects"
          />
          <div>
            <p className="kpi-big" data-testid="kpi-projects-total">
              {projects.length}
            </p>
            <ChartLegend entries={entries} />
          </div>
        </div>
      )}
    </Widget>
  );
}

export function HoursWidget({ tasks }: { tasks: readonly Task[] }) {
  const { t, lang } = useI18n();
  const totals = hoursTotals(tasks);
  const h = (value: number) => formatHours(value, lang);
  const pct = totals.planned > 0 ? Math.round((totals.logged / totals.planned) * 100) : 0;
  const rows = [
    { label: t('dash.planned'), value: totals.planned, color: '--bar-planned' },
    { label: t('dash.logged'), value: totals.logged, color: '--bar-logged' },
    { label: t('dash.remaining'), value: totals.remaining, color: '--bar-unallocated' },
  ];
  return (
    <Widget id="hours" title={t('dash.widget.hours')}>
      {tasks.length === 0 ? (
        <EmptyState>{t('dash.noTasks')}</EmptyState>
      ) : (
        <>
          <ChartCanvas
            kind="bar"
            horizontal
            labels={rows.map((r) => r.label)}
            series={[{ label: t('dash.widget.hours'), data: rows.map((r) => r.value), color: rows.map((r) => r.color) }]}
            ariaLabel={t('dash.hoursAria', { planned: h(totals.planned), logged: h(totals.logged), remaining: h(totals.remaining) })}
            height={150}
            testId="chart-hours"
          />
          <ChartLegend entries={rows.map((r) => ({ ...r, value: `${h(r.value)} h` }))} />
          <p className="text-muted text-small">{t('dash.completionLine', { pct })}</p>
        </>
      )}
    </Widget>
  );
}

export function StatusWidget({ tasks }: { tasks: readonly Task[] }) {
  const { t } = useI18n();
  const counts = tasksByStatus(tasks);
  const entries: LegendEntry[] = TASK_STATUSES.map((status) => ({ label: t(`taskStatus.${status}`), value: counts[status], color: STATUS_COLOR[status] }));
  return (
    <Widget id="tasksByStatus" title={t('dash.widget.tasksByStatus')}>
      {tasks.length === 0 ? (
        <EmptyState>{t('dash.noTasks')}</EmptyState>
      ) : (
        <div className="widget-chart-row">
          <ChartCanvas
            kind="doughnut"
            labels={entries.map((e) => e.label)}
            series={[{ label: t('dash.widget.tasksByStatus'), data: entries.map((e) => Number(e.value)), color: entries.map((e) => e.color) }]}
            ariaLabel={t('dash.statusAria', { summary: entries.map((e) => `${e.label}: ${e.value}`).join(', ') })}
            height={170}
            testId="chart-status"
          />
          <ChartLegend entries={entries} />
        </div>
      )}
    </Widget>
  );
}

export function OverPlannedWidget({ tasks, sort }: { tasks: readonly Task[]; sort: TaskSort }) {
  const { t, lang } = useI18n();
  const list = useMemo(() => sortTasks(overPlannedTasks(tasks), sort), [tasks, sort]);
  return (
    <Widget id="overPlanned" title={t('dash.widget.overPlanned')}>
      <p className="kpi-big" data-testid="kpi-over-planned">
        {list.length}
      </p>
      {list.length === 0 ? (
        <p className="text-muted">{t('dash.noOverPlanned')}</p>
      ) : (
        <ul className="widget-list">
          {list.slice(0, LIST_LIMIT).map((task) => (
            <li key={task.id}>
              <Link to={`/projects/${task.project_id}/tasks/${task.id}`}>{task.name}</Link>
              <span className="excess-label">+{formatHours(task.excess_hours, lang)} h</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > 0 && (
        <Link className="widget-more" to="/review?over=1">
          {t('dash.openReview')} <Icon name="arrow-right" size={14} />
        </Link>
      )}
    </Widget>
  );
}

export function DeadlinesWidget({ tasks, sort }: { tasks: readonly Task[]; sort: TaskSort }) {
  const { t, lang } = useI18n();
  const today = todayISO();
  const list = useMemo(() => {
    const entries = upcomingDeadlines(tasks, today, DEADLINE_DAYS);
    const order = new Map(sortTasks(entries.map((entry) => entry.task), sort).map((task, index) => [task.id, index]));
    return [...entries].sort((a, b) => order.get(a.task.id)! - order.get(b.task.id)!);
  }, [tasks, today, sort]);
  return (
    <Widget id="deadlines" title={t('dash.widget.deadlines')}>
      <p className="text-muted text-small">{t('dash.deadlinesHint', { days: DEADLINE_DAYS })}</p>
      {list.length === 0 ? (
        <p className="text-muted">{t('dash.noDeadlines')}</p>
      ) : (
        <ul className="widget-list">
          {list.slice(0, LIST_LIMIT).map(({ task, daysLeft, overdue }) => (
            <li key={task.id}>
              <Link to={`/projects/${task.project_id}/tasks/${task.id}`}>{task.name}</Link>
              <span className={overdue ? 'badge badge-danger' : daysLeft <= 3 ? 'badge badge-warning' : 'badge badge-neutral'}>
                {formatDate(task.due_date, lang, { day: 'numeric', month: 'short' })}
                {overdue ? ` · ${t('dash.overdue')}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      {list.length > LIST_LIMIT && <p className="text-muted text-small">{t('dash.moreItems', { count: list.length - LIST_LIMIT })}</p>}
    </Widget>
  );
}

export function ResourceLoadWidget({ resources, slots }: { resources: readonly Resource[]; slots: readonly Slot[] }) {
  const { t, lang } = useI18n();
  const today = todayISO();
  const range = useMemo(() => ({ start: today, end: addDays(today, LOAD_WEEKS * 7 - 1), days: LOAD_WEEKS * 7 }), [today]);
  const visible = useMemo(() => resources.filter((resource) => !resource.hidden), [resources]);
  const { rows, loaded } = useResourceLoadRows(visible, slots, range, 'week');
  const top = useMemo(
    () => [...rows].sort((a, b) => utilization(b.allocated, b.available) - utilization(a.allocated, a.available) || b.allocated - a.allocated).slice(0, LOAD_RESOURCES),
    [rows],
  );
  const h = (value: number) => formatHours(value, lang);
  return (
    <Widget id="resourceLoad" title={t('dash.widget.resourceLoad')} wide>
      <p className="text-muted text-small">{t('dash.resourceLoadHint', { weeks: LOAD_WEEKS })}</p>
      {!loaded ? (
        <Loading />
      ) : top.length === 0 ? (
        <EmptyState>{t('dash.noResources')}</EmptyState>
      ) : (
        <>
          <ChartCanvas
            kind="bar"
            labels={top.map((row) => resourceName(row.resource))}
            series={[
              { label: t('dash.allocated'), data: top.map((row) => row.allocated), color: '--bar-allocated' },
              { label: t('dash.available'), data: top.map((row) => row.available), color: '--bar-planned' },
            ]}
            ariaLabel={t('dash.resourceLoadAria', { summary: top.map((row) => `${resourceName(row.resource)}: ${h(row.allocated)}/${h(row.available)} h`).join('; ') })}
            height={230}
            testId="chart-resource-load"
          />
          <ChartLegend
            entries={[
              { label: t('dash.allocated'), value: `${h(top.reduce((sum, r) => sum + r.allocated, 0))} h`, color: '--bar-allocated' },
              { label: t('dash.available'), value: `${h(top.reduce((sum, r) => sum + r.available, 0))} h`, color: '--bar-planned' },
            ]}
          />
          <table className="sr-only">
            <caption>{t('dash.widget.resourceLoad')}</caption>
            <thead>
              <tr>
                <th>{t('nav.resources')}</th>
                <th>{t('dash.allocated')}</th>
                <th>{t('dash.available')}</th>
              </tr>
            </thead>
            <tbody>
              {top.map((row) => (
                <tr key={row.resource.id}>
                  <th>{resourceName(row.resource)}</th>
                  <td>{h(row.allocated)}</td>
                  <td>{h(row.available)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <Link className="widget-more" to="/resource-load">
        {t('dash.openResourceLoad')} <Icon name="arrow-right" size={14} />
      </Link>
    </Widget>
  );
}

export function AlertsWidget() {
  const { t } = useI18n();
  const state = useAsync(() => utilsApi.warnings({ days: DEFAULT_DAYS_AHEAD }), []);
  const warnings = state.data;
  return (
    <Widget id="alerts" title={t('dash.widget.alerts')}>
      {state.error ? (
        <ErrorState error={state.error} onRetry={() => void state.reload()} />
      ) : !warnings ? (
        <Loading />
      ) : (
        <>
          <p className="kpi-big" data-testid="kpi-alerts-total">
            {countWarnings(warnings)}
          </p>
          <ul className="widget-list compact">
            {ALERT_GROUP_ORDER.map((type) => (
              <li key={type}>
                <span>{t(`alerts.group.${type}`)}</span>
                <strong>{countsByGroup(warnings)[type]}</strong>
              </li>
            ))}
          </ul>
          <p className="text-muted text-small">{t('dash.alertsHint', { days: DEFAULT_DAYS_AHEAD })}</p>
        </>
      )}
      <Link className="widget-more" to="/alerts">
        {t('dash.openAlerts')} <Icon name="arrow-right" size={14} />
      </Link>
    </Widget>
  );
}
