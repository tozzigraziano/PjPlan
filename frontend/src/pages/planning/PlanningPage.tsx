import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { slotsApi } from '../../api/endpoints';
import type { ISODate, Resource, Slot, SlotWriteResult, Task } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { SlotDialog, type SlotDraft } from '../../components/SlotDialog';
import { Checkbox, EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDate, isISODate, rangesOverlap, todayISO } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import {
  analyzeResourceLoad,
  buildCalendar,
  DAY_WIDTH,
  endDateForHours,
  isAssignable,
  moveRange,
  packRows,
  PLANNER_VIEWS,
  resizeRange,
  shiftAnchor,
  snapDate,
  summarizeResource,
  timelineRange,
  type PlannerView,
} from '../../lib/planner';
import { clientNameOf, projectOptionLabel, taskSearchText, unassignedCounts } from '../../lib/planningFilters';
import { announceSlotResult, slotIdsFromWarnings } from '../../lib/slots';
import { useCan } from '../../stores/auth';
import { resourceName, useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';
import { PlannerGrid, type DragPayload, type Lane } from './PlannerGrid';
import { SlotExportMenu } from './SlotExportMenu';
import { TaskPanel } from './TaskPanel';
import { calendarRange, useBoard, useCalendarData } from './usePlanningData';

interface DialogState {
  task: Task;
  slot?: Slot;
  draft?: SlotDraft;
}

const CLOSED_TASK = ['completed', 'cancelled'];

export function PlanningPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.planning') }]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const view = (PLANNER_VIEWS.includes(params.get('view') as PlannerView) ? params.get('view') : 'week') as PlannerView;
  const anchorParam = params.get('date') ?? '';
  const anchor = isISODate(anchorParam) ? anchorParam : todayISO();
  const projectFilter = params.get('project') ?? '';
  const conflictsOnly = params.get('conflicts') === '1';
  const showHidden = params.get('hidden') === '1';
  const resourceFilter = useMemo(() => (params.get('resources') ?? '').split(',').filter(Boolean).map(Number), [params]);

  const canCreateSlot = useCan(SECTION.allocationSlots, 'create');
  const canUpdateSlot = useCan(SECTION.allocationSlots, 'update');
  const canDeleteSlot = useCan(SECTION.allocationSlots, 'delete');
  const canExportSlots = useCan(SECTION.allocationSlots, 'export');
  const board = useBoard();
  const dragRef = useRef<DragPayload | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  const range = useMemo(() => timelineRange(view, anchor), [view, anchor]);
  const data = board.data;
  const tasksById = useMemo(() => new Map((data?.tasks ?? []).map((task) => [task.id, task])), [data?.tasks]);
  const projectsById = useMemo(() => new Map((data?.projects ?? []).map((project) => [project.id, project])), [data?.projects]);
  const visibleResources = useMemo(
    () =>
      (data?.resources ?? []).filter(
        (resource) => (showHidden || !resource.hidden) && (resourceFilter.length === 0 || resourceFilter.includes(resource.id)),
      ),
    [data?.resources, showHidden, resourceFilter],
  );
  const calRange = useMemo(() => calendarRange(range, data?.slots ?? []), [range, data?.slots]);
  const calendarData = useCalendarData(
    visibleResources.map((resource) => resource.id),
    calRange.from,
    calRange.to,
  );
  const holidaySet = useMemo(() => new Set(calendarData.holidays.keys()), [calendarData.holidays]);

  // Clienti e utenti (se leggibili) arricchiscono filtro progetti e ricerca task (feedback 31 e 32)
  const clients = useLookup('clients');
  const users = useLookup('users');
  const clientNames = useMemo(() => {
    const names = new Map<number, string>();
    for (const project of data?.projects ?? []) {
      const name = clientNameOf(project, clients ?? []);
      if (name) names.set(project.id, name);
    }
    return names;
  }, [data?.projects, clients]);
  const unassignedByProject = useMemo(() => unassignedCounts(data?.tasks ?? [], data?.projects ?? []), [data?.tasks, data?.projects]);

  const lanes = useMemo<Lane[]>(() => {
    if (!data) return [];
    return visibleResources
      .map((resource) => {
        const availability = calendarData.availability.get(resource.id);
        const calendar = buildCalendar(resource, holidaySet, availability?.absences, availability?.permits);
        const all = data.slots.filter((slot) => slot.resource_id === resource.id);
        const analysis = analyzeResourceLoad(all, calendar);
        const inWindow = all.filter((slot) => rangesOverlap(slot.start_date, slot.end_date, range.start, range.end));
        // Il filtro progetto non nasconde gli slot degli altri progetti della risorsa: restano visibili (in grigio, sola
        // consultazione) per capire dove inserire nuovi slot
        const filtered = inWindow.filter((slot) => !conflictsOnly || analysis.conflictingSlots.has(slot.id) || flagged.has(slot.id));
        const rows = packRows(filtered);
        const rowCount = Math.max(1, ...[...rows.values()].map((row) => row + 1));
        return { resource, slots: filtered, rows, rowCount, calendar, analysis, summary: summarizeResource(analysis.load, calendar, range, analysis.overtime), availability };
      })
      .filter(
        (lane) =>
          !conflictsOnly ||
          lane.slots.length > 0 ||
          [...lane.analysis.overloadedDays].some((date) => date >= range.start && date <= range.end),
      );
  }, [data, visibleResources, calendarData, holidaySet, range, conflictsOnly, flagged]);

  // Con il filtro progetto attivo, gli slot di task di altri progetti sono "neutri": visibili ma non modificabili da qui
  const isOtherProject = (slot: Slot) => projectFilter !== '' && String(tasksById.get(slot.task_id)?.project_id) !== projectFilter;

  const unallocated = useMemo(
    () =>
      (data?.tasks ?? [])
        .filter((task) => isAssignable(task) && projectsById.get(task.project_id)?.status === 'open')
        .filter((task) => !projectFilter || String(task.project_id) === projectFilter)
        .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.id - b.id),
    [data?.tasks, projectsById, projectFilter],
  );

  // Testo di ricerca dei task da assegnare: dati del task + progetto (nome, codice, codice cliente) + cliente
  const searchIndex = useMemo(() => {
    const ownerOf = (id: number | null) => (id === null ? null : (users?.find((user) => user.id === id)?.email ?? null));
    return new Map(
      unallocated.map((task) => [
        task.id,
        taskSearchText(task, {
          project: projectsById.get(task.project_id),
          clientName: clientNames.get(task.project_id),
          ownerLabel: ownerOf(task.task_owner_id),
          statusLabel: t(`taskStatus.${task.status}`),
          locationLabel: t(`location.${task.location_type}`),
        }),
      ]),
    );
  }, [unallocated, projectsById, clientNames, users, t]);

  const canEditSlot = (slot: Slot) => {
    const task = tasksById.get(slot.task_id);
    const project = task ? projectsById.get(task.project_id) : undefined;
    return canUpdateSlot && !isOtherProject(slot) && project?.status === 'open' && !!task && !CLOSED_TASK.includes(task.status);
  };

  const applySlotResult = (result: SlotWriteResult, messageKey: string) => {
    board.setData((current) => {
      if (!current) return current;
      const exists = current.slots.some((slot) => slot.id === result.slot.id);
      return {
        ...current,
        slots: exists ? current.slots.map((slot) => (slot.id === result.slot.id ? result.slot : slot)) : [...current.slots, result.slot],
        tasks: current.tasks.map((task) => (task.id === result.task.id ? result.task : task)),
      };
    });
    const ids = slotIdsFromWarnings(result.warnings);
    setFlagged(new Set(result.warnings.length > 0 ? [...ids, result.slot.id] : []));
    announceSlotResult(messageKey, result.warnings);
  };

  const removeSlotLocally = (slot: Slot, task: Task) => {
    board.setData((current) =>
      current
        ? { ...current, slots: current.slots.filter((item) => item.id !== slot.id), tasks: current.tasks.map((item) => (item.id === task.id ? task : item)) }
        : current,
    );
    setSelected((current) => {
      const next = new Set(current);
      next.delete(slot.id);
      return next;
    });
  };

  const updateSlot = async (slot: Slot, body: Record<string, unknown>) => {
    setBusy(true);
    try {
      applySlotResult(await slotsApi.update(slot.task_id, slot.id, body), 'slots.updated');
    } catch (error) {
      notifyError(error);
      setFlagged(new Set([slot.id]));
    } finally {
      setBusy(false);
    }
  };

  const openNewSlot = (task: Task, resource: Resource | null, date: ISODate | null) => {
    const lane = resource ? lanes.find((item) => item.resource.id === resource.id) : undefined;
    const start = date ? snapDate(view, date) : (task.start_date ?? todayISO());
    const flags = { allow_saturday: task.saturday_work, allow_sunday: task.sunday_work, allow_holidays: task.holiday_work, load_pct: 100 };
    const target = task.unallocated_hours > 0 ? task.unallocated_hours : (resource?.hours_per_day ?? 8);
    const end = lane ? endDateForHours(start, target, lane.calendar, flags, 120) : start;
    setDialog({ task, draft: { resourceId: resource?.id ?? null, startDate: start, endDate: end, suggestedHours: task.unallocated_hours > 0 ? task.unallocated_hours : null } });
  };

  const onDropTask = (resource: Resource, date: ISODate, taskId: number) => {
    const task = tasksById.get(taskId);
    if (task) openNewSlot(task, resource, date);
  };

  const onMoveSlot = (slot: Slot, resource: Resource, newStart: ISODate) => {
    const next = moveRange(slot, newStart);
    if (next.start_date === slot.start_date && resource.id === slot.resource_id) return;
    void updateSlot(slot, { ...next, resource_id: resource.id });
  };

  const onResizeSlot = (slot: Slot, edge: 'start' | 'end', date: ISODate) => {
    const next = resizeRange(slot, edge, date);
    if (next.start_date === slot.start_date && next.end_date === slot.end_date) return;
    void updateSlot(slot, next);
  };

  const onOpenSlot = (slot: Slot) => {
    const task = tasksById.get(slot.task_id);
    if (!task) return;
    if (canEditSlot(slot)) setDialog({ task, slot });
    else navigate(`/projects/${task.project_id}/tasks/${task.id}`);
  };

  const toggleSelect = (slotId: number) => {
    const slot = data?.slots.find((item) => item.id === slotId);
    if (slot && isOtherProject(slot)) return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(slotId)) next.delete(slotId);
      else next.add(slotId);
      return next;
    });
  };

  const deleteSelected = async () => {
    const slots = (data?.slots ?? []).filter((slot) => selected.has(slot.id));
    if (!(await confirmDialog({ title: t('planner.deleteSelected'), message: t('planner.deleteSelectedConfirm', { count: slots.length }), danger: true, confirmLabel: t('common.delete') })))
      return;
    setBusy(true);
    let deleted = 0;
    for (const slot of slots) {
      try {
        const result = await slotsApi.remove(slot.task_id, slot.id);
        removeSlotLocally(slot, result.task);
        deleted++;
      } catch (error) {
        notifyError(error);
      }
    }
    setBusy(false);
    if (deleted > 0) toast.success(t('planner.deletedCount', { count: deleted }));
  };

  const allResources = data?.resources ?? [];
  const toggleResource = (id: number) => {
    const current = new Set(resourceFilter);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    setParam({ resources: [...current].join(',') || null });
  };

  return (
    <section className="planning-page">
      <PageHeader title={t('nav.planning')} subtitle={t('planner.subtitle')} />
      <div className="planner-toolbar" role="toolbar" aria-label={t('planner.toolbar')}>
        <div className="segmented" role="group" aria-label={t('planner.view')}>
          {PLANNER_VIEWS.map((item) => (
            <button key={item} type="button" aria-pressed={view === item} className={view === item ? 'active' : undefined} onClick={() => setParam({ view: item })}>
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
          <input type="date" value={anchor} onChange={(e) => e.target.value && setParam({ date: e.target.value })} aria-label={t('planner.goToDate')} />
          <span className="range-label" aria-live="polite">
            {formatDate(range.start, lang)} – {formatDate(range.end, lang)}
          </span>
        </div>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={projectFilter} onChange={(e) => setParam({ project: e.target.value || null })}>
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {projectOptionLabel(project, clientNames.get(project.id) ?? null, unassignedByProject.get(project.id) ?? 0, {
                  clientCode: t('planner.projectClientCode'),
                  closed: t('projectStatus.closed'),
                  unassigned: (count) => t('planner.unassignedCount', { count }),
                })}
              </option>
            ))}
          </select>
        </label>
        <details className="dropdown">
          <summary className="btn btn-sm">
            <Icon name="users" /> {t('planner.resources')} {resourceFilter.length > 0 ? `(${resourceFilter.length})` : ''}
          </summary>
          <div className="dropdown-panel">
            {allResources.map((resource) => (
              <Checkbox key={resource.id} label={resourceName(resource)} checked={resourceFilter.includes(resource.id)} onChange={() => toggleResource(resource.id)} />
            ))}
            {resourceFilter.length > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => setParam({ resources: null })}>
                {t('planner.allResources')}
              </button>
            )}
          </div>
        </details>
        <Checkbox label={t('planner.conflictsOnly')} checked={conflictsOnly} onChange={(value) => setParam({ conflicts: value ? '1' : null })} />
        <Checkbox label={t('planner.showHidden')} checked={showHidden} onChange={(value) => setParam({ hidden: value ? '1' : null })} />
        {canExportSlots && <SlotExportMenu project={projectFilter} resources={resourceFilter} range={range} />}
        <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
          <Icon name="refresh" />
        </button>
      </div>

      {selected.size > 0 && (
        <div className="selection-bar" role="status">
          <span>{t('planner.selectedCount', { count: selected.size })}</span>
          {canDeleteSlot && (
            <button type="button" className="btn btn-sm btn-danger" onClick={() => void deleteSelected()} disabled={busy}>
              <Icon name="trash" /> {t('planner.deleteSelected')}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={() => setSelected(new Set())}>
            {t('planner.clearSelection')}
          </button>
        </div>
      )}

      <ul className="legend" aria-label={t('planner.legend')}>
        <li><span className="swatch swatch-holiday" /> {t('planner.holiday')}</li>
        <li><span className="swatch swatch-nonworking" /> {t('planner.nonWorking')}</li>
        <li><span className="swatch swatch-absence" /> {t('planner.absence')}</li>
        <li><span className="swatch swatch-travel" /> {t('planner.travelBlock')}</li>
        <li><span className="swatch swatch-overload" /> {t('planner.overloadLegend')}</li>
        <li><span className="swatch swatch-conflict" /> {t('planner.conflict')}</li>
        {projectFilter && <li data-testid="legend-other-projects"><span className="swatch swatch-other-project" /> {t('planner.otherProjectLegend')}</li>}
        <li className="text-muted">{t('planner.keyboardHint')}</li>
      </ul>

      {board.error ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : (
        <div className={canCreateSlot ? 'planning-layout' : 'planning-layout no-panel'} aria-busy={busy || board.loading}>
          {canCreateSlot && (
            <TaskPanel tasks={unallocated} projectsById={projectsById} searchIndex={searchIndex} clientNames={clientNames} canAssign={canCreateSlot} dragRef={dragRef} onAssign={(task) => openNewSlot(task, null, null)} />
          )}
          <div className="planner-scroll">
            {lanes.length === 0 ? (
              <EmptyState>{conflictsOnly ? t('planner.noConflicts') : t('planner.noResources')}</EmptyState>
            ) : (
              <PlannerGrid
                view={view}
                range={range}
                dayWidth={DAY_WIDTH[view]}
                lanes={lanes}
                tasksById={tasksById}
                projectsById={projectsById}
                holidays={calendarData.holidays}
                selected={selected}
                flagged={flagged}
                canEdit={canEditSlot}
                isNeutral={isOtherProject}
                canDrop={canCreateSlot || canUpdateSlot}
                dragRef={dragRef}
                onDropTask={onDropTask}
                onMoveSlot={onMoveSlot}
                onResizeSlot={onResizeSlot}
                onOpenSlot={onOpenSlot}
                onToggleSelect={toggleSelect}
              />
            )}
          </div>
        </div>
      )}

      {dialog && (
        <SlotDialog
          task={tasksById.get(dialog.task.id) ?? dialog.task}
          resources={(data?.resources ?? []).filter((resource) => !resource.hidden || resource.id === dialog.slot?.resource_id)}
          slot={dialog.slot}
          draft={dialog.draft}
          onClose={() => setDialog(null)}
          onSaved={(result) => {
            applySlotResult(result, dialog.slot ? 'slots.updated' : 'slots.created');
            setDialog(null);
          }}
          onDeleted={(result, slot) => {
            removeSlotLocally(slot, result.task);
            toast.success(t('slots.deleted'));
            setDialog(null);
          }}
        />
      )}
    </section>
  );
}
