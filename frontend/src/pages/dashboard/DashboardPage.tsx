import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Checkbox, ErrorState, Loading, PageHeader } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { filterProjects, filterTasks, TASK_SORTS, type TaskSort } from '../../lib/dashboard';
import {
  defaultLayout,
  loadLayout,
  moveWidget,
  saveLayout,
  toggleWidget,
  visibleWidgets,
  type DashboardLayout,
  type WidgetId,
} from '../../lib/dashboardLayout';
import { SECTION } from '../../lib/permissions';
import { useAuthStore, useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { useLookup } from '../../stores/lookups';
import { AlertsWidget, DeadlinesWidget, HoursWidget, OverPlannedWidget, ProjectsWidget, ResourceLoadWidget, StatusWidget } from './widgets';

const WIDGET_TITLE: Record<WidgetId, MessageKey> = {
  projects: 'dash.widget.projects',
  hours: 'dash.widget.hours',
  tasksByStatus: 'dash.widget.tasksByStatus',
  overPlanned: 'dash.widget.overPlanned',
  resourceLoad: 'dash.widget.resourceLoad',
  deadlines: 'dash.widget.deadlines',
  alerts: 'dash.widget.alerts',
};

const SORT_LABEL: Record<TaskSort, MessageKey> = {
  due: 'dash.sort.due',
  name: 'dash.sort.name',
  remaining: 'dash.sort.remaining',
  excess: 'dash.sort.excess',
};

/**
 * Dashboard personalizzabile (spec §9): KPI con grafici Chart.js, filtri per cliente/progetto e ordinamento delle liste.
 * Widget visibili, ordine, filtri e ordinamento sono salvati nel localStorage del browser, per utente.
 */
export function DashboardPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.dashboard') }]);
  const userId = useAuthStore((state) => state.user?.id ?? 0);
  const board = useBoardData();
  const clients = useLookup('clients') ?? [];
  const canResources = useCan(SECTION.resources);
  const canSlots = useCan(SECTION.allocationSlots);
  const canTasks = useCan(SECTION.tasks);
  const canLoad = canResources && canSlots;
  const canAlerts = canSlots && canTasks;
  const [layout, setLayout] = useState<DashboardLayout>(() => loadLayout(userId));
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => saveLayout(userId, layout), [userId, layout]);

  const available = useMemo(() => {
    const ids = new Set<WidgetId>(['projects', 'hours', 'tasksByStatus', 'overPlanned', 'deadlines']);
    if (canLoad) ids.add('resourceLoad');
    if (canAlerts) ids.add('alerts');
    return ids;
  }, [canLoad, canAlerts]);

  const data = board.data;
  const filters = layout.filters;
  const projects = useMemo(() => (data ? filterProjects(data.projects, filters) : []), [data, filters]);
  const tasks = useMemo(() => (data ? filterTasks(data.tasks, data.projects, filters) : []), [data, filters]);
  const filteredTaskIds = useMemo(() => new Set(tasks.map((task) => task.id)), [tasks]);
  const slots = useMemo(() => (data?.slots ?? []).filter((slot) => filteredTaskIds.has(slot.task_id)), [data?.slots, filteredTaskIds]);
  const projectOptions = useMemo(
    () => (data?.projects ?? []).filter((project) => filters.clientId === null || project.client_id === filters.clientId),
    [data?.projects, filters.clientId],
  );
  const shown = visibleWidgets(layout, available);

  const update = (next: DashboardLayout) => setLayout(next);
  const setFilters = (patch: Partial<DashboardLayout['filters']>) => update({ ...layout, filters: { ...layout.filters, ...patch } });

  const render = (id: WidgetId) => {
    switch (id) {
      case 'projects':
        return <ProjectsWidget key={id} projects={projects} />;
      case 'hours':
        return <HoursWidget key={id} tasks={tasks} />;
      case 'tasksByStatus':
        return <StatusWidget key={id} tasks={tasks} />;
      case 'overPlanned':
        return <OverPlannedWidget key={id} tasks={tasks} sort={layout.sort} />;
      case 'deadlines':
        return <DeadlinesWidget key={id} tasks={tasks} sort={layout.sort} />;
      case 'resourceLoad':
        return <ResourceLoadWidget key={id} resources={data?.resources ?? []} slots={slots} />;
      case 'alerts':
        return <AlertsWidget key={id} />;
    }
  };

  return (
    <section className="dashboard-page">
      <PageHeader
        title={t('nav.dashboard')}
        subtitle={t('dash.subtitle')}
        actions={
          <>
            <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
              <Icon name="refresh" />
            </button>
            <button type="button" className="btn btn-sm" aria-expanded={customizing} aria-controls="dashboard-customize" onClick={() => setCustomizing(!customizing)}>
              <Icon name="eye" /> {t('dash.customize')}
            </button>
          </>
        }
      />

      <div className="toolbar" role="group" aria-label={t('dash.filters')}>
        {clients.length > 0 && (
          <label className="inline-field">
            <span>{t('nav.clients')}</span>
            <select
              value={filters.clientId ?? ''}
              onChange={(e) => setFilters({ clientId: e.target.value ? Number(e.target.value) : null, projectId: null })}
              data-testid="dash-filter-client"
            >
              <option value="">{t('common.all')}</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select
            key={projectOptions.length}
            value={filters.projectId ?? ''}
            onChange={(e) => setFilters({ projectId: e.target.value ? Number(e.target.value) : null })}
            data-testid="dash-filter-project"
          >
            <option value="">{t('common.all')}</option>
            {projectOptions.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('dash.sortLists')}</span>
          <select value={layout.sort} onChange={(e) => update({ ...layout, sort: e.target.value as TaskSort })} data-testid="dash-sort">
            {TASK_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {t(SORT_LABEL[sort])}
              </option>
            ))}
          </select>
        </label>
      </div>

      {customizing && (
        <div className="card customize-panel" id="dashboard-customize" role="region" aria-label={t('dash.customize')}>
          <p className="text-muted text-small">{t('dash.customizeHint')}</p>
          <ul className="customize-list">
            {layout.widgets
              .filter((widget) => available.has(widget.id))
              .map((widget, index, visibleList) => (
                <li key={widget.id} data-testid={`customize-${widget.id}`}>
                  <Checkbox label={t(WIDGET_TITLE[widget.id])} checked={widget.visible} onChange={(checked) => update(toggleWidget(layout, widget.id, checked))} />
                  <span className="customize-moves">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={index === 0}
                      aria-label={t('common.moveUp', { name: t(WIDGET_TITLE[widget.id]) })}
                      onClick={() => update(moveWidget(layout, widget.id, -1, available))}
                    >
                      <Icon name="chevron-up" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={index === visibleList.length - 1}
                      aria-label={t('common.moveDown', { name: t(WIDGET_TITLE[widget.id]) })}
                      onClick={() => update(moveWidget(layout, widget.id, 1, available))}
                    >
                      <Icon name="chevron-down" />
                    </button>
                  </span>
                </li>
              ))}
          </ul>
          <button type="button" className="btn btn-sm" onClick={() => update(defaultLayout())}>
            {t('dash.resetLayout')}
          </button>
        </div>
      )}

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <p className="empty-state">{t('dash.allHidden')}</p>
      ) : (
        <div className="widget-grid" data-testid="widget-grid">
          {shown.map(render)}
        </div>
      )}
    </section>
  );
}
