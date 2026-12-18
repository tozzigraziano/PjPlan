import { useMemo, type CSSProperties, type DragEvent, type MutableRefObject } from 'react';
import type { ISODate, Project, Resource, Slot, Task } from '../../api/types';
import { ColorDot } from '../../components/ui';
import { useI18n } from '../../i18n';
import { addDays, dayOfWeek, diffDays, formatDate, formatHours, isoWeek, todayISO } from '../../lib/dates';
import { colorFor } from '../../lib/format';
import { dateAtOffset, groupDays, headerRows, placeRange, type GroupKind, type PlannerView, type ResourceCalendar, type ResourceLoad, type ResourceSummary, type TimelineRange } from '../../lib/planner';
import { resourceName } from '../../stores/lookups';
import type { Availability } from './usePlanningData';

export type DragPayload =
  | { kind: 'task'; taskId: number }
  | { kind: 'slot'; slotId: number; grabOffset: number }
  | { kind: 'resize'; slotId: number; edge: 'start' | 'end' };

export interface Lane {
  resource: Resource;
  slots: Slot[];
  rows: Map<number, number>;
  rowCount: number;
  calendar: ResourceCalendar;
  analysis: ResourceLoad;
  summary: ResourceSummary;
  availability: Availability | undefined;
}

interface PlannerGridProps {
  view: PlannerView;
  range: TimelineRange;
  dayWidth: number;
  lanes: Lane[];
  tasksById: Map<number, Task>;
  projectsById: Map<number, Project>;
  holidays: Map<ISODate, string>;
  selected: Set<number>;
  flagged: Set<number>;
  canEdit: (slot: Slot) => boolean;
  /** Slot di altri progetti rispetto al filtro attivo: colore neutro, sola consultazione. */
  isNeutral?: (slot: Slot) => boolean;
  canDrop: boolean;
  dragRef: MutableRefObject<DragPayload | null>;
  onDropTask: (resource: Resource, date: ISODate, taskId: number) => void;
  onMoveSlot: (slot: Slot, resource: Resource, newStart: ISODate) => void;
  onResizeSlot: (slot: Slot, edge: 'start' | 'end', date: ISODate) => void;
  onOpenSlot: (slot: Slot) => void;
  onToggleSelect: (slotId: number) => void;
}

const ROW_HEIGHT = 30;

function inRanges(date: ISODate, ranges: readonly { start_date: ISODate; end_date: ISODate }[]) {
  return ranges.some((range) => range.start_date <= date && date <= range.end_date);
}

/**
 * Timeline risorse in CSS Grid: una corsia per risorsa, una colonna per giorno (la larghezza del giorno cambia
 * con la vista). Gli slot si trascinano (spostamento) o si ridimensionano dai bordi; i task si rilasciano sulle corsie.
 */
export function PlannerGrid(props: PlannerGridProps) {
  const { view, range, dayWidth, lanes, tasksById, projectsById, holidays, selected, flagged, canEdit, canDrop, dragRef } = props;
  const { t, lang } = useI18n();
  const today = todayISO();
  const days = useMemo(() => Array.from({ length: range.days }, (_, i) => addDays(range.start, i)), [range]);
  const locale = lang === 'it' ? 'it-IT' : 'en-GB';
  // Larghezza minima del giorno per vista; le colonne si allargano per riempire lo spazio disponibile
  const columns = `repeat(${range.days}, minmax(var(--day-w), 1fr))`;

  const groupLabel = (kind: GroupKind, start: ISODate, span: number) => {
    if (kind === 'day') {
      return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${start}T00:00:00Z`));
    }
    if (kind === 'week') {
      return span >= 3 || view === 'day' ? `${t('planner.weekShort')}${isoWeek(start)}${view === 'day' ? ` · ${formatDate(start, lang, { day: 'numeric', month: 'short' })}` : ''}` : '';
    }
    return span >= 10 ? formatDate(start, lang, { month: view === 'month' ? 'short' : 'long', year: 'numeric' }) : '';
  };

  // Larghezza effettiva di un giorno nella corsia (le colonne sono elastiche)
  const dayWidthOf = (lane: Element) => lane.getBoundingClientRect().width / range.days || dayWidth;

  const dropDate = (event: DragEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return dateAtOffset(range, event.clientX - rect.left, dayWidthOf(event.currentTarget));
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>, lane: Lane) => {
    const payload = dragRef.current;
    if (!payload) return;
    if (payload.kind === 'resize') {
      const slot = lane.slots.find((item) => item.id === payload.slotId);
      if (!slot) return; // il ridimensionamento resta sulla corsia della risorsa dello slot
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = payload.kind === 'task' ? 'copy' : 'move';
    const index = diffDays(range.start, dropDate(event));
    event.currentTarget.style.setProperty('--drop-col', String(index + 1));
    event.currentTarget.classList.add('drag-over');
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.classList.remove('drag-over');
  };

  const onDrop = (event: DragEvent<HTMLDivElement>, lane: Lane) => {
    event.preventDefault();
    event.currentTarget.classList.remove('drag-over');
    const payload = dragRef.current;
    dragRef.current = null;
    if (!payload) return;
    const date = dropDate(event);
    if (payload.kind === 'task') {
      props.onDropTask(lane.resource, date, payload.taskId);
      return;
    }
    const slot = lanes.flatMap((item) => item.slots).find((item) => item.id === payload.slotId);
    if (!slot) return;
    if (payload.kind === 'slot') props.onMoveSlot(slot, lane.resource, addDays(date, -payload.grabOffset));
    else props.onResizeSlot(slot, payload.edge, date);
  };

  const startSlotDrag = (event: DragEvent<HTMLDivElement>, slot: Slot) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const laneWidth = event.currentTarget.parentElement ? dayWidthOf(event.currentTarget.parentElement) : dayWidth;
    const visibleOffset = Math.max(0, Math.floor((event.clientX - rect.left) / laneWidth));
    const hidden = slot.start_date < range.start ? diffDays(slot.start_date, range.start) : 0;
    dragRef.current = { kind: 'slot', slotId: slot.id, grabOffset: visibleOffset + hidden };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `slot:${slot.id}`);
  };

  const startResize = (event: DragEvent<HTMLSpanElement>, slot: Slot, edge: 'start' | 'end') => {
    event.stopPropagation();
    dragRef.current = { kind: 'resize', slotId: slot.id, edge };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `resize:${slot.id}:${edge}`);
  };

  return (
    <div className={`planner view-${view}`} style={{ '--day-w': `${dayWidth}px` } as CSSProperties} data-testid="planner-grid">
      <div className="planner-head">
        {headerRows(view).map((kind) => (
          <div className="planner-row" key={kind}>
            <div className="res-cell head-cell">{kind === headerRows(view)[0] ? t('planner.resources') : ''}</div>
            <div className="lane-head" style={{ gridTemplateColumns: columns }}>
              {groupDays(range, kind).map((group) => {
                const holiday = kind === 'day' ? holidays.get(group.start) : undefined;
                const dow = dayOfWeek(group.start);
                const cls = [
                  'head-group',
                  `head-${kind}`,
                  kind === 'day' && (dow === 0 || dow === 6) ? 'is-weekend' : '',
                  holiday ? 'is-holiday' : '',
                  kind === 'day' && group.start === today ? 'is-today' : '',
                ].join(' ');
                return (
                  <div key={group.key} className={cls} style={{ gridColumn: `${group.index + 1} / span ${group.span}` }} title={holiday ?? formatDate(group.start, lang, { dateStyle: 'full' })}>
                    {groupLabel(kind, group.start, group.span)}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {lanes.map((lane) => {
        const { resource, analysis, summary } = lane;
        const over = summary.allocated > summary.available + summary.overtime + 1e-6;
        const pct = summary.available + summary.overtime > 0 ? Math.min(100, (summary.allocated / (summary.available + summary.overtime)) * 100) : summary.allocated > 0 ? 100 : 0;
        return (
          <div className="planner-row lane-row" key={resource.id} data-testid={`lane-${resource.id}`}>
            <div className="res-cell">
              <div className="res-name">
                <ColorDot color={resource.color} />
                <span>{resourceName(resource)}</span>
              </div>
              <div className={over ? 'res-summary over' : 'res-summary'} title={t('planner.summaryTitle')}>
                <span className="mini-meter" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span data-testid={`lane-summary-${resource.id}`}>
                  {t('planner.summary', { allocated: formatHours(summary.allocated, lang), available: formatHours(summary.available, lang) })}
                  {summary.overtime > 0 && (
                    <span className="overtime-note" data-testid={`lane-overtime-${resource.id}`}>
                      {' '}
                      {t('planner.summaryOvertime', { hours: formatHours(summary.overtime, lang) })}
                    </span>
                  )}
                </span>
              </div>
            </div>
            <div
              className="lane"
              style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${Math.max(1, lane.rowCount)}, ${ROW_HEIGHT}px)` }}
              onDragOver={canDrop ? (event) => onDragOver(event, lane) : undefined}
              onDragLeave={canDrop ? onDragLeave : undefined}
              onDrop={canDrop ? (event) => onDrop(event, lane) : undefined}
              aria-label={t('planner.laneLabel', { name: resourceName(resource) })}
              role="group"
            >
              {days.map((date, index) => {
                const dow = dayOfWeek(date);
                const holiday = holidays.get(date);
                const absent = lane.availability ? inRanges(date, lane.availability.absences.filter((a) => a.approved)) : false;
                const travel = lane.availability ? inRanges(date, lane.availability.travelBlocks) : false;
                const permit = lane.availability?.permits.some((p) => p.approved && p.date === date) ?? false;
                const overloaded = analysis.overloadedDays.has(date);
                const notes = [
                  holiday && `${t('planner.holiday')}: ${holiday}`,
                  absent && t('planner.absence'),
                  permit && t('planner.permit'),
                  travel && t('planner.travelBlock'),
                  overloaded && t('planner.overloaded', { hours: formatHours(analysis.load.get(date) ?? 0, lang) }),
                ].filter(Boolean);
                const cls = [
                  'day-cell',
                  !resource.working_days.includes(dow) ? 'non-working' : '',
                  holiday ? 'holiday' : '',
                  absent ? 'absence' : '',
                  permit ? 'permit' : '',
                  travel ? 'travel-block' : '',
                  overloaded ? 'overloaded' : '',
                  date === today ? 'is-today' : '',
                  view === 'day' || dow !== 1 ? '' : 'week-start',
                  view === 'month' && date.endsWith('-01') ? 'month-start' : '',
                ].join(' ');
                return (
                  <div
                    key={date}
                    className={cls}
                    data-date={date}
                    style={{ gridColumn: index + 1 }}
                    title={notes.length > 0 ? `${formatDate(date, lang)} – ${notes.join(' · ')}` : undefined}
                  />
                );
              })}
              <div className="drop-indicator" aria-hidden="true" />
              {lane.slots.map((slot) => {
                const placement = placeRange(slot.start_date, slot.end_date, range);
                if (!placement) return null;
                const task = tasksById.get(slot.task_id);
                const project = task ? projectsById.get(task.project_id) : undefined;
                const editable = canEdit(slot);
                const neutral = props.isNeutral?.(slot) ?? false;
                const conflict = analysis.conflictingSlots.has(slot.id) || flagged.has(slot.id);
                const label =
                  t('planner.slotLabel', {
                    task: task?.name ?? `#${slot.task_id}`,
                    project: project?.name ?? '',
                    start: formatDate(slot.start_date, lang),
                    end: formatDate(slot.end_date, lang),
                    hours: formatHours(slot.allocated_hours, lang),
                    load: slot.load_pct,
                  }) +
                  (slot.overtime_hours_per_day > 0 ? ` – ${t('planner.slotOvertime', { hours: formatHours(slot.overtime_hours_per_day, lang) })}` : '') +
                  (neutral ? ` – ${t('planner.otherProjectTask')}` : '');
                const cls = [
                  'slot',
                  neutral ? 'neutral' : '',
                  conflict ? 'conflict' : '',
                  selected.has(slot.id) ? 'selected' : '',
                  flagged.has(slot.id) ? 'flagged' : '',
                  placement.clippedStart ? 'clip-start' : '',
                  placement.clippedEnd ? 'clip-end' : '',
                  editable ? 'editable' : '',
                ].join(' ');
                return (
                  <div
                    key={slot.id}
                    className={cls}
                    style={{ gridColumn: `${placement.column} / span ${placement.span}`, gridRow: (lane.rows.get(slot.id) ?? 0) + 1, '--slot-color': neutral ? 'var(--color-muted)' : colorFor(task?.project_id ?? 0) } as CSSProperties}
                    draggable={editable}
                    onDragStart={editable ? (event) => startSlotDrag(event, slot) : undefined}
                    onDragEnd={() => (dragRef.current = null)}
                    data-testid={`slot-${slot.id}`}
                    data-slot-id={slot.id}
                    data-neutral={neutral ? 'true' : undefined}
                    title={label + (conflict ? ` – ${t('planner.conflict')}` : '')}
                  >
                    {editable && !placement.clippedStart && (
                      <span className="resize-handle start" draggable onDragStart={(event) => startResize(event, slot, 'start')} aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      className="slot-body"
                      aria-label={label + (conflict ? ` – ${t('planner.conflict')}` : '')}
                      aria-pressed={selected.has(slot.id)}
                      onClick={(event) => {
                        if (event.ctrlKey || event.metaKey || event.shiftKey) props.onToggleSelect(slot.id);
                        else props.onOpenSlot(slot);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === ' ') {
                          event.preventDefault();
                          props.onToggleSelect(slot.id);
                        }
                      }}
                    >
                      {conflict && <span className="slot-flag" aria-hidden="true">!</span>}
                      <span className="slot-title">{task?.name ?? `#${slot.task_id}`}</span>
                      <span className="slot-hours">{formatHours(slot.allocated_hours, lang)}h</span>
                      {slot.overtime_hours_per_day > 0 && (
                        <span className="slot-overtime" data-testid={`slot-overtime-${slot.id}`} title={t('planner.slotOvertime', { hours: formatHours(slot.overtime_hours_per_day, lang) })}>
                          +{formatHours(slot.overtime_hours_per_day, lang)}h
                        </span>
                      )}
                    </button>
                    {editable && !placement.clippedEnd && (
                      <span className="resize-handle end" draggable onDragStart={(event) => startResize(event, slot, 'end')} aria-hidden="true" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
