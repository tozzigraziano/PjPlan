import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { projectsApi } from '../../api/endpoints';
import type { Milestone, Project, Revision, Slot, Task } from '../../api/types';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Loading, TaskStatusBadge } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDate, formatHours, diffDays, todayISO } from '../../lib/dates';
import { barFill, barLayout, buildGanttRows, columnOf, ganttFocusDate, ganttRange, GANTT_DAY_WIDTH, visibleMilestones, type GanttRow, type GanttZoom } from '../../lib/gantt';
import { groupDays, headerRows, placeRange, type TimelineRange } from '../../lib/planner';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { useHeaderLabel } from './useHeaderLabel';

interface ProjectGanttProps {
  project: Project;
  tasks: readonly Task[];
  slots: readonly Slot[];
  zoom: GanttZoom;
}

/**
 * Gantt del progetto in CSS Grid (1 colonna = 1 giorno): task raggruppati per revisione, milestone, barra del task con
 * riempimenti di assegnato/consuntivato (stessa logica delle tre barre) e marcatore di oggi. I task senza date usano
 * l'intervallo dei loro slot; senza né date né slot restano in elenco senza barra.
 */
export function ProjectGantt({ project, tasks, slots, zoom }: ProjectGanttProps) {
  const { t, lang } = useI18n();
  const today = todayISO();
  const canRevisions = useCan(SECTION.revisions);
  const canMilestones = useCan(SECTION.milestones);
  const headerLabel = useHeaderLabel(zoom);
  const extras = useAsync(async () => {
    const [revisions, milestones] = await Promise.all([
      canRevisions ? projectsApi.revisions(project.id).catch((): Revision[] => []) : Promise.resolve<Revision[]>([]),
      canMilestones ? projectsApi.milestones(project.id).catch((): Milestone[] => []) : Promise.resolve<Milestone[]>([]),
    ]);
    return { revisions, milestones };
  }, [project.id, canRevisions, canMilestones]);

  const slotsByTask = useMemo(() => {
    const map = new Map<number, Slot[]>();
    for (const slot of slots) map.set(slot.task_id, [...(map.get(slot.task_id) ?? []), slot]);
    return map;
  }, [slots]);

  const rows = useMemo(() => buildGanttRows(extras.data?.revisions ?? [], tasks, slotsByTask), [extras.data?.revisions, tasks, slotsByTask]);
  const milestones = useMemo(() => extras.data?.milestones ?? [], [extras.data]);
  const contentDates = useMemo(
    () => [...rows.flatMap((row) => [row.span.start, row.span.end, row.type === 'task' ? row.span.slotEnd : null]), ...milestones.map((milestone) => milestone.date)],
    [rows, milestones],
  );
  const range: TimelineRange = useMemo(() => ganttRange(contentDates, today), [contentDates, today]);

  // All'apertura (e al cambio di zoom) porta in vista oggi o l'inizio dei contenuti, non l'inizio della finestra
  const scrollRef = useRef<HTMLDivElement>(null);
  const ready = extras.data !== undefined;
  const focusDate = ganttFocusDate(contentDates, today);
  useEffect(() => {
    const container = scrollRef.current;
    const track = container?.querySelector<HTMLElement>('.gantt-track:not(.gantt-track-head)');
    if (!container || !track) return;
    const fraction = Math.max(0, diffDays(range.start, focusDate)) / range.days;
    container.scrollLeft = Math.max(0, fraction * track.getBoundingClientRect().width - 24);
  }, [ready, zoom, range.start, range.days, focusDate]);

  if (extras.error) return <ErrorState error={extras.error} onRetry={() => void extras.reload()} />;
  if (!extras.data) return <Loading />;
  if (tasks.length === 0 && milestones.length === 0) return <EmptyState>{t('gantt.noTasks')}</EmptyState>;

  const todayColumn = columnOf(today, range);
  const todayPct = todayColumn === null ? null : ((todayColumn - 0.5) / range.days) * 100;
  const style = {
    '--days': range.days,
    '--weeks': range.days / 7,
    '--day-w': `${GANTT_DAY_WIDTH[zoom]}px`,
    ...(todayPct === null ? {} : { '--today-pct': `${todayPct}%` }),
  } as CSSProperties;
  const columns = `repeat(${range.days}, minmax(0, 1fr))`;
  const shownMilestones = visibleMilestones(milestones, range);

  const renderBar = (row: Extract<GanttRow, { type: 'task' }>) => {
    const { task, span } = row;
    const layout = barLayout(span, range);
    if (!layout) return null;
    const fill = barFill(task);
    const label = t('gantt.barLabel', {
      task: task.name,
      start: formatDate(span.start, lang),
      end: formatDate(span.end, lang),
      planned: formatHours(task.planned_hours, lang),
      allocated: formatHours(task.allocated_hours, lang),
      logged: formatHours(task.logged_hours, lang),
    });
    const cls = [
      'gantt-bar',
      `status-${task.status}`,
      span.kind === 'slots' ? 'from-slots' : '',
      span.kind === 'start_only' || span.kind === 'due_only' ? 'marker' : '',
      fill.excess ? 'is-excess' : '',
      layout.clippedStart ? 'clip-start' : '',
      layout.clippedEnd ? 'clip-end' : '',
    ].join(' ');
    const slotLayout = span.kind === 'dates' && span.slotStart && span.slotEnd ? placeRange(span.slotStart, span.slotEnd, range) : null;
    return (
      <>
        <Link
          to={`/projects/${task.project_id}/tasks/${task.id}`}
          className={cls}
          style={{ gridColumn: `${layout.column} / span ${layout.span}` }}
          title={label}
          aria-label={label}
          data-testid={`gantt-bar-${task.id}`}
        >
          <span className="gantt-fill gantt-fill-alloc" style={{ width: `${fill.allocatedPct}%` }} />
          <span className="gantt-fill gantt-fill-logged" style={{ width: `${fill.loggedPct}%` }} />
          <span className="gantt-bar-text">{task.name}</span>
        </Link>
        {slotLayout && span.slotStart && span.slotEnd && (
          <span
            className="gantt-slotspan"
            style={{ gridColumn: `${slotLayout.column} / span ${slotLayout.span}` }}
            title={t('gantt.slotSpanTitle', { start: formatDate(span.slotStart, lang), end: formatDate(span.slotEnd, lang) })}
            aria-hidden="true"
          />
        )}
      </>
    );
  };

  return (
    <div className="gantt-scroll" ref={scrollRef} data-testid="project-gantt">
      <div className={`gantt zoom-${zoom}`} style={style}>
        <div className="gantt-head">
          {headerRows(zoom).map((kind, rowIndex) => (
            <div className="gantt-row" key={kind}>
              <div className="gantt-label head-cell">{rowIndex === 0 ? t('gantt.tasks') : ''}</div>
              <div className="gantt-track gantt-track-head" style={{ gridTemplateColumns: columns }}>
                {groupDays(range, kind).map((group) => (
                  <div key={group.key} className={`head-group head-${kind}`} style={{ gridColumn: `${group.index + 1} / span ${group.span}` }}>
                    {headerLabel(kind, group.start, group.span)}
                  </div>
                ))}
                {rowIndex === headerRows(zoom).length - 1 && todayColumn !== null && (
                  <span className="gantt-today-flag" style={{ left: `${todayPct}%` }} data-testid="gantt-today">
                    {t('planner.today')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {shownMilestones.length > 0 && (
          <div className="gantt-row" data-testid="gantt-milestones">
            <div className="gantt-label">
              <Icon name="star" size={14} /> {t('gantt.milestones')}
            </div>
            <div className="gantt-track" style={{ gridTemplateColumns: columns }}>
              {shownMilestones.map((milestone) => (
                <span
                  key={milestone.id}
                  className={milestone.completed ? 'gantt-milestone done' : 'gantt-milestone'}
                  style={{ gridColumn: columnOf(milestone.date, range) ?? 1 }}
                  title={`${milestone.name} · ${formatDate(milestone.date, lang)}`}
                >
                  <span className="diamond" aria-hidden="true" />
                  <span className="gantt-milestone-name">{milestone.name}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {rows.map((row) =>
          row.type === 'group' ? (
            <div className="gantt-row gantt-group" key={row.key}>
              <div className="gantt-label">
                <strong>{row.revision ? `${t('gantt.revision')} ${row.revision.code}${row.revision.title ? ` – ${row.revision.title}` : ''}` : t('gantt.noRevision')}</strong>
                <span className="text-muted text-small">{row.taskCount}</span>
              </div>
              <div className="gantt-track" style={{ gridTemplateColumns: columns }}>
                {(() => {
                  const layout = barLayout(row.span, range);
                  return layout ? <span className="gantt-group-bar" style={{ gridColumn: `${layout.column} / span ${layout.span}` }} aria-hidden="true" /> : null;
                })()}
              </div>
            </div>
          ) : (
            <div className="gantt-row" key={row.key} data-testid={`gantt-row-${row.task.id}`}>
              <div className="gantt-label">
                <Link to={`/projects/${row.task.project_id}/tasks/${row.task.id}`} className="gantt-task-link">
                  {row.task.name}
                </Link>
                <TaskStatusBadge status={row.task.status} />
                {row.span.kind === 'undated' && <span className="badge badge-neutral">{t('gantt.noDates')}</span>}
              </div>
              <div className="gantt-track" style={{ gridTemplateColumns: columns }}>
                {renderBar(row)}
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
