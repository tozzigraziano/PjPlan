import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { Checkbox, EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { formatDate, isISODate, todayISO } from '../../lib/dates';
import { GANTT_ZOOMS, type GanttZoom } from '../../lib/gantt';
import { SECTION } from '../../lib/permissions';
import { shiftAnchor, timelineRange } from '../../lib/planner';
import { useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { resourceName } from '../../stores/lookups';
import { ProjectGantt } from './ProjectGantt';
import { ResourceGantt } from './ResourceGantt';

type Mode = 'project' | 'resource';

/** Gantt per progetto (task per revisione con milestone) e per risorsa (slot nel tempo), con zoom giorno/settimana/mese. */
export function GanttPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.gantt') }]);
  const [params, setParams] = useSearchParams();
  const board = useBoardData();
  const canSlots = useCan(SECTION.allocationSlots);
  const canResources = useCan(SECTION.resources);
  const canResourceMode = canSlots && canResources;
  const mode: Mode = params.get('mode') === 'resource' && canResourceMode ? 'resource' : 'project';
  const zoom = (GANTT_ZOOMS.includes(params.get('zoom') as GanttZoom) ? params.get('zoom') : 'week') as GanttZoom;
  const anchorParam = params.get('date') ?? '';
  const anchor = isISODate(anchorParam) ? anchorParam : todayISO();
  const showHidden = params.get('hidden') === '1';
  const data = board.data;

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  const projectParam = Number(params.get('project'));
  const projectId = data?.projects.some((project) => project.id === projectParam) ? projectParam : null;
  const selectedProject = mode === 'project' ? (data?.projects.find((project) => project.id === projectId) ?? data?.projects[0]) : undefined;
  const resourceParam = Number(params.get('resource'));
  const resourceId = data?.resources.some((resource) => resource.id === resourceParam) ? resourceParam : null;
  const range = useMemo(() => timelineRange(zoom, anchor), [zoom, anchor]);

  const projectTasks = useMemo(() => (selectedProject ? (data?.tasks ?? []).filter((task) => task.project_id === selectedProject.id) : []), [data?.tasks, selectedProject]);
  const projectTaskIds = useMemo(() => new Set(projectTasks.map((task) => task.id)), [projectTasks]);
  const projectSlots = useMemo(() => (data?.slots ?? []).filter((slot) => projectTaskIds.has(slot.task_id)), [data?.slots, projectTaskIds]);

  return (
    <section className="gantt-page">
      <PageHeader title={t('nav.gantt')} subtitle={t('gantt.subtitle')} />
      <div className="planner-toolbar" role="toolbar" aria-label={t('gantt.toolbar')}>
        {canResourceMode && (
          <div className="segmented" role="group" aria-label={t('gantt.mode')}>
            {(['project', 'resource'] as const).map((item) => (
              <button key={item} type="button" aria-pressed={mode === item} className={mode === item ? 'active' : undefined} onClick={() => setParam({ mode: item === 'project' ? null : item })} data-testid={`gantt-mode-${item}`}>
                {t(`gantt.mode_${item}`)}
              </button>
            ))}
          </div>
        )}
        <div className="segmented" role="group" aria-label={t('gantt.zoom')}>
          {GANTT_ZOOMS.map((item) => (
            <button key={item} type="button" aria-pressed={zoom === item} className={zoom === item ? 'active' : undefined} onClick={() => setParam({ zoom: item === 'week' ? null : item })} data-testid={`gantt-zoom-${item}`}>
              {t(`planner.view_${item}`)}
            </button>
          ))}
        </div>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={mode === 'project' ? (selectedProject?.id ?? '') : (projectId ?? '')} onChange={(e) => setParam({ project: e.target.value || null })} data-testid="gantt-project">
            {mode === 'resource' && <option value="">{t('common.all')}</option>}
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        {mode === 'resource' && (
          <>
            <label className="inline-field">
              <span>{t('nav.resources')}</span>
              <select key={data?.resources.length ?? 0} value={resourceId ?? ''} onChange={(e) => setParam({ resource: e.target.value || null })} data-testid="gantt-resource">
                <option value="">{t('planner.allResources')}</option>
                {(data?.resources ?? [])
                  .filter((resource) => !resource.hidden || resource.id === resourceId)
                  .map((resource) => (
                    <option key={resource.id} value={resource.id}>
                      {resourceName(resource)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="date-nav">
              <button type="button" className="btn btn-sm" onClick={() => setParam({ date: shiftAnchor(zoom, anchor, -1) })} aria-label={t('planner.previous')}>
                <Icon name="chevron-left" />
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setParam({ date: null })}>
                {t('planner.today')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setParam({ date: shiftAnchor(zoom, anchor, 1) })} aria-label={t('planner.next')}>
                <Icon name="chevron-right" />
              </button>
              <span className="range-label" aria-live="polite">
                {formatDate(range.start, lang)} – {formatDate(range.end, lang)}
              </span>
            </div>
            <Checkbox label={t('planner.showHidden')} checked={showHidden} onChange={(value) => setParam({ hidden: value ? '1' : null })} />
          </>
        )}
        <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
          <Icon name="refresh" />
        </button>
      </div>

      {mode === 'resource' && (
        <ul className="legend" aria-label={t('planner.legend')}>
          <li><span className="swatch swatch-holiday" /> {t('planner.holiday')}</li>
          <li><span className="swatch swatch-nonworking" /> {t('planner.nonWorking')}</li>
          <li><span className="swatch swatch-absence" /> {t('planner.absence')}</li>
          <li><span className="swatch swatch-travel" /> {t('planner.travelBlock')}</li>
          <li><span className="swatch swatch-overload" /> {t('planner.overloadLegend')}</li>
          <li className="text-muted">{t('gantt.readOnlyHint')}</li>
        </ul>
      )}
      {mode === 'project' && (
        <ul className="legend" aria-label={t('planner.legend')}>
          <li><span className="swatch swatch-gantt-alloc" /> {t('gantt.legendAllocated')}</li>
          <li><span className="swatch swatch-gantt-logged" /> {t('gantt.legendLogged')}</li>
          <li><span className="swatch swatch-gantt-excess" /> {t('gantt.legendExcess')}</li>
          <li><span className="swatch swatch-gantt-slots" /> {t('gantt.legendFromSlots')}</li>
          <li><span className="swatch swatch-gantt-slotspan" /> {t('gantt.legendSlotSpan')}</li>
        </ul>
      )}

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : mode === 'project' ? (
        selectedProject ? (
          <ProjectGantt key={selectedProject.id} project={selectedProject} tasks={projectTasks} slots={projectSlots} zoom={zoom} />
        ) : (
          <EmptyState>{t('gantt.noProjects')}</EmptyState>
        )
      ) : (
        <ResourceGantt
          resources={data.resources}
          projects={data.projects}
          tasks={data.tasks}
          slots={data.slots}
          view={zoom}
          range={range}
          projectId={projectId}
          resourceId={resourceId}
          showHidden={showHidden}
        />
      )}
    </section>
  );
}
