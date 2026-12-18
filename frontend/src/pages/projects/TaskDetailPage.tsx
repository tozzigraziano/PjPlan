import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { clientsApi, projectsApi, slotsApi, tasksApi, timeLogsApi } from '../../api/endpoints';
import type { Slot, Task, TimeLog } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { SlotDialog } from '../../components/SlotDialog';
import { TaskBars } from '../../components/TaskBars';
import { AsyncContent, ClosedBanner, DeadlineBadge, EmptyState, PageHeader, TaskStatusBadge } from '../../components/ui';
import { Markdown } from '../../components/Markdown';
import { ReportPanel } from '../../components/ReportPanel';
import { useI18n } from '../../i18n';
import { formatDate, formatHours, todayISO } from '../../lib/dates';
import { isApiError, notifyError } from '../../lib/errors';
import { formatAddress, userLabel } from '../../lib/format';
import { SECTION } from '../../lib/permissions';
import { deadlineStatus, taskWindow } from '../../lib/progress';
import { announceSlotResult } from '../../lib/slots';
import { linkSummary } from '../../lib/taskLinks';
import { folderPathNames } from '../../lib/taskFolders';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { resourceName, useLookup } from '../../stores/lookups';
import { useTaskClipboard } from '../../stores/taskClipboard';
import { toast } from '../../stores/toast';
import { TimeLogForm } from '../../components/TimeLogForm';
import { AttachmentsPanel } from './tabs/AttachmentsTab';
import { TaskComments } from './TaskComments';
import { TaskDialog } from './TaskDialog';

const CLOSED_TASK = ['completed', 'cancelled'];

function TaskLinkList({ tasks, projectId }: { tasks: Task[]; projectId: number }) {
  if (tasks.length === 0) return <>—</>;
  return (
    <>
      {tasks.map((item, index) => (
        <span key={item.id}>
          {index > 0 && ', '}
          <Link to={`/projects/${projectId}/tasks/${item.id}`}>{item.name}</Link>
        </span>
      ))}
    </>
  );
}

export function TaskDetailPage() {
  const { t, lang } = useI18n();
  const params = useParams();
  const projectId = Number(params.projectId);
  const taskId = Number(params.taskId);
  const navigate = useNavigate();
  const canReadSlots = useCan(SECTION.allocationSlots);
  const canReadLogs = useCan(SECTION.timeLogs);
  const canReadAttachments = useCan(SECTION.attachments);
  const canCreateSlot = useCan(SECTION.allocationSlots, 'create');
  const canUpdateSlot = useCan(SECTION.allocationSlots, 'update');
  const canDeleteSlot = useCan(SECTION.allocationSlots, 'delete');
  const canCreateLog = useCan(SECTION.timeLogs, 'create');
  const canDeleteLog = useCan(SECTION.timeLogs, 'delete');
  const canUpdateTask = useCan(SECTION.tasks, 'update');
  const canDeleteTask = useCan(SECTION.tasks, 'delete');
  const canCreateTask = useCan(SECTION.tasks, 'create');
  const resources = useLookup('resources') ?? [];
  const clients = useLookup('clients') ?? [];
  const users = useLookup('users') ?? [];
  const me = useAuthStore((s) => s.user);

  const state = useAsync(async () => {
    const [task, project, revisions, folders, milestones, tasks] = await Promise.all([
      tasksApi.get(taskId),
      projectsApi.get(projectId),
      projectsApi.revisions(projectId).catch(() => []),
      projectsApi.folders(projectId).catch(() => []),
      projectsApi.milestones(projectId).catch(() => []),
      projectsApi.tasks(projectId),
    ]);
    return { task, project, revisions, folders, milestones, tasks };
  }, [projectId, taskId]);
  const slots = useAsync(() => (canReadSlots ? slotsApi.list(taskId) : Promise.resolve([])), [taskId, canReadSlots]);
  const logs = useAsync(() => (canReadLogs ? timeLogsApi.list(taskId) : Promise.resolve([])), [taskId, canReadLogs]);
  const address = useAsync(async () => {
    const data = state.data;
    if (!data?.task.address_id || data.project.client_id === null) return null;
    const list = await clientsApi.addresses(data.project.client_id).catch(() => []);
    return list.find((item) => item.id === data.task.address_id) ?? null;
  }, [state.data?.task.address_id, state.data?.project.client_id]);

  const [editing, setEditing] = useState(false);
  const [slotDialog, setSlotDialog] = useState<Slot | 'new' | null>(null);

  const data = state.data;
  const client = data?.project.client_id ? clients.find((c) => c.id === data.project.client_id) : undefined;
  useBreadcrumbs([
    ...(client ? [{ label: t('nav.clients'), to: '/clients' }, { label: client.name, to: `/clients/${client.id}` }] : [{ label: t('nav.projects'), to: '/projects' }]),
    { label: data?.project.name ?? '…', to: `/projects/${projectId}` },
    ...(data?.task.revision_id ? [{ label: data.revisions.find((r) => r.id === data.task.revision_id)?.code ?? '…', to: `/projects/${projectId}` }] : []),
    ...(data?.task.folder_id !== null && data?.task.folder_id !== undefined
      ? folderPathNames(data.folders, data.task.folder_id).map((label) => ({ label, to: `/projects/${projectId}` }))
      : []),
    { label: data?.task.name ?? '…' },
  ]);

  if (!data) return <AsyncContent state={state}>{() => null}</AsyncContent>;
  const { task, project } = data;
  const projectOpen = project.status === 'open';
  const acceptsWork = projectOpen && !CLOSED_TASK.includes(task.status);
  const setTask = (updated: Task) => state.setData((current) => (current ? { ...current, task: updated } : current));
  const fail = (error: unknown) => {
    notifyError(error);
    if (isApiError(error, 'PROJECT_CLOSED') || isApiError(error, 'TASK_NOT_EDITABLE')) void state.reload();
  };
  const taskWin = taskWindow(task, slots.data ?? []);
  const status = deadlineStatus(task, todayISO(), taskWin.plannedEnd);

  const removeTask = async () => {
    if (!(await confirmDialog({ title: t('tasks.delete'), message: t('tasks.deleteConfirm', { name: task.name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await tasksApi.remove(task.id);
      toast.success(t('common.deleted'));
      navigate(`/projects/${projectId}`);
    } catch (error) {
      fail(error);
    }
  };

  // «Copia» mette il task in memoria: «Incolla task» (elenco task del progetto) lo duplica dove si desidera
  const copyTask = () => {
    useTaskClipboard.getState().copy(task, project.name);
    toast.success(t('tasks.copiedToClipboard', { name: task.name }));
  };

  const deleteSlot = async (slot: Slot) => {
    if (!(await confirmDialog({ title: t('slots.delete'), message: t('slots.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      const result = await slotsApi.remove(task.id, slot.id);
      setTask(result.task);
      slots.setData((list) => list?.filter((item) => item.id !== slot.id));
      toast.success(t('slots.deleted'));
    } catch (error) {
      fail(error);
    }
  };

  const deleteLog = async (log: TimeLog) => {
    if (!(await confirmDialog({ title: t('timeLogs.delete'), message: t('timeLogs.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      const result = await timeLogsApi.remove(task.id, log.id);
      setTask(result.task);
      logs.setData((list) => list?.filter((item) => item.id !== log.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      fail(error);
    }
  };

  const location = t(`location.${task.location_type}`) + (address.data ? ` – ${address.data.label ?? ''} ${formatAddress(address.data)}` : '');
  const linkedTasks = linkSummary(task, new Map(data.tasks.map((item) => [item.id, item])));

  return (
    <section>
      <PageHeader
        title={
          <>
            {task.name} <TaskStatusBadge status={task.status} /> <DeadlineBadge status={status} />
          </>
        }
        subtitle={
          <Link to={`/projects/${project.id}`}>
            <Icon name="folder" size={14} /> {project.name}
          </Link>
        }
        actions={
          projectOpen && (
            <>
              {canUpdateTask && (
                <button type="button" className="btn" onClick={() => setEditing(true)}>
                  <Icon name="edit" /> {t('common.edit')}
                </button>
              )}
              {canCreateTask && (
                <button type="button" className="btn" onClick={copyTask} data-testid="task-copy">
                  <Icon name="copy" /> {t('tasks.copy')}
                </button>
              )}
              {canDeleteTask && (
                <button type="button" className="btn btn-danger-ghost" onClick={() => void removeTask()}>
                  <Icon name="trash" /> {t('common.delete')}
                </button>
              )}
            </>
          )
        }
      />
      {!projectOpen && <ClosedBanner />}
      {projectOpen && CLOSED_TASK.includes(task.status) && (
        <div className="banner banner-info" role="status">
          {t('tasks.closedTaskBanner', { status: t(`taskStatus.${task.status}`) })}
        </div>
      )}

      <div className="panel task-summary" data-testid="task-summary">
        <TaskBars task={task} />
        <dl className="kpi-list">
          <div>
            <dt>{t('tasks.plannedHours')}</dt>
            <dd data-testid="kpi-planned">{formatHours(task.planned_hours, lang)} h</dd>
          </div>
          <div>
            <dt>{t('tasks.allocatedHours')}</dt>
            <dd data-testid="kpi-allocated">{formatHours(task.allocated_hours, lang)} h</dd>
          </div>
          <div>
            <dt>{t('tasks.unallocatedHours')}</dt>
            <dd data-testid="kpi-unallocated">{formatHours(task.unallocated_hours, lang)} h</dd>
          </div>
          <div>
            <dt>{t('tasks.loggedHours')}</dt>
            <dd data-testid="kpi-logged">{formatHours(task.logged_hours, lang)} h</dd>
          </div>
          <div>
            <dt>{t('tasks.remainingHours')}</dt>
            <dd data-testid="kpi-remaining">{formatHours(task.remaining_hours, lang)} h</dd>
          </div>
          <div>
            <dt>{t('tasks.completion')}</dt>
            <dd data-testid="kpi-completion">{task.completion_pct}%</dd>
          </div>
          {task.over_planned && (
            <div className="kpi-excess">
              <dt>{t('tasks.excessHours')}</dt>
              <dd data-testid="kpi-excess">+{formatHours(task.excess_hours, lang)} h</dd>
            </div>
          )}
        </dl>
        <p className="text-small text-muted">
          {t('tasks.window', {
            start: formatDate(taskWin.start, lang),
            due: formatDate(taskWin.due, lang),
            plannedEnd: formatDate(taskWin.plannedEnd, lang),
          })}{' '}
          · {t(`deadline.${status}`)} <span title={t('deadline.ruleHint')}>ⓘ</span>
        </p>
      </div>

      <div className="detail-grid">
        <div className="panel">
          <h2>{t('tasks.details')}</h2>
          <dl className="info-list">
            <dt>{t('tasks.owner')}</dt>
            <dd>{userLabel(task.task_owner_id, users, me)}</dd>
            <dt>{t('tasks.revision')}</dt>
            <dd>{data.revisions.find((r) => r.id === task.revision_id)?.code ?? t('tasks.noRevision')}</dd>
            {task.folder_id !== null && (
              <>
                <dt>{t('tasks.folder')}</dt>
                <dd data-testid="task-folder-path">{folderPathNames(data.folders, task.folder_id).join(' / ') || '—'}</dd>
              </>
            )}
            <dt>{t('common.startDate')}</dt>
            <dd>{formatDate(task.start_date, lang)}</dd>
            <dt>{t('tasks.dueDate')}</dt>
            <dd>{formatDate(task.due_date, lang)}</dd>
            <dt>{t('tasks.timeSlot')}</dt>
            <dd>{task.time_slot_start || task.time_slot_end ? `${task.time_slot_start ?? '…'} – ${task.time_slot_end ?? '…'}` : '—'}</dd>
            <dt>{t('tasks.location')}</dt>
            <dd>{location}</dd>
            <dt>{t('tasks.workExceptions')}</dt>
            <dd>
              {[task.saturday_work && t('tasks.saturdayWork'), task.sunday_work && t('tasks.sundayWork'), task.holiday_work && t('tasks.holidayWork'), task.flexible_date && t('tasks.flexibleDate')]
                .filter(Boolean)
                .join(', ') || '—'}
            </dd>
            <dt>{t('tasks.milestone')}</dt>
            <dd>{data.milestones.find((m) => m.id === task.linked_milestone_id)?.name ?? '—'}</dd>
            <dt>{t('tasks.startLinkedTo')}</dt>
            <dd data-testid="task-links-start">
              <TaskLinkList tasks={linkedTasks.after} projectId={projectId} />
            </dd>
            <dt>{t('tasks.endLinkedTo')}</dt>
            <dd data-testid="task-links-end">
              <TaskLinkList tasks={linkedTasks.before} projectId={projectId} />
            </dd>
            {task.annotation && (
              <>
                <dt>{t('tasks.annotation')}</dt>
                <dd>{task.annotation}</dd>
              </>
            )}
          </dl>
        </div>
        <div className="panel">
          <h2>{t('common.description')}</h2>
          <Markdown source={task.description} />
          <h2>{t('common.notes')}</h2>
          <Markdown source={task.notes} />
        </div>
      </div>

      {canReadSlots && (
        <div className="panel">
          <div className="panel-header">
            <h2>{t('slots.title')}</h2>
            {acceptsWork && canCreateSlot && (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setSlotDialog('new')}>
                <Icon name="plus" /> {t('slots.new')}
              </button>
            )}
          </div>
          <AsyncContent state={slots}>
            {(list) =>
              list.length === 0 ? (
                <EmptyState>{t('slots.empty')}</EmptyState>
              ) : (
                <div className="table-wrap">
                  <table className="table" data-testid="slots-table">
                    <thead>
                      <tr>
                        <th>{t('slots.resource')}</th>
                        <th>{t('slots.period')}</th>
                        <th className="col-num">{t('slots.hours')}</th>
                        <th className="col-num">{t('slots.loadPct')}</th>
                        <th className="col-num">{t('slots.overtimeColumn')}</th>
                        <th>{t('slots.exceptions')}</th>
                        <th className="col-actions">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((slot) => (
                        <tr key={slot.id}>
                          <td>{resourceName(resources.find((r) => r.id === slot.resource_id))}</td>
                          <td>
                            {formatDate(slot.start_date, lang)} → {formatDate(slot.end_date, lang)}
                          </td>
                          <td className="col-num">{formatHours(slot.allocated_hours, lang)} h</td>
                          <td className="col-num">{slot.load_pct}%</td>
                          <td className="col-num" data-testid={`slot-overtime-cell-${slot.id}`}>
                            {slot.overtime_hours_per_day > 0 ? t('slots.overtimeShort', { hours: formatHours(slot.overtime_hours_per_day, lang) }) : '—'}
                          </td>
                          <td>
                            {[slot.allow_saturday && t('slots.saturdayShort'), slot.allow_sunday && t('slots.sundayShort'), slot.allow_holidays && t('slots.holidaysShort')]
                              .filter(Boolean)
                              .join(', ') || '—'}
                          </td>
                          <td className="col-actions">
                            {acceptsWork && canUpdateSlot && (
                              <button type="button" className="btn btn-sm" onClick={() => setSlotDialog(slot)} aria-label={t('slots.edit')}>
                                <Icon name="edit" />
                              </button>
                            )}
                            {projectOpen && canDeleteSlot && (
                              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void deleteSlot(slot)} aria-label={t('slots.delete')}>
                                <Icon name="trash" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </AsyncContent>
        </div>
      )}

      {canReadLogs && (
        <div className="panel">
          <h2>{t('timeLogs.title')}</h2>
          {acceptsWork && canCreateLog && (
            <TimeLogForm
              task={task}
              slots={slots.data ?? []}
              disabled={false}
              onSaved={(log, updated) => {
                setTask(updated);
                logs.setData((list) => [...(list ?? []), log].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id));
              }}
            />
          )}
          <AsyncContent state={logs}>
            {(list) =>
              list.length === 0 ? (
                <EmptyState>{t('timeLogs.empty')}</EmptyState>
              ) : (
                <div className="table-wrap">
                  <table className="table" data-testid="time-logs-table">
                    <thead>
                      <tr>
                        <th>{t('common.date')}</th>
                        <th>{t('slots.resource')}</th>
                        <th className="col-num">{t('timeLogs.hours')}</th>
                        <th>{t('timeLogs.slot')}</th>
                        <th>{t('common.notes')}</th>
                        <th className="col-actions">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((log) => {
                        const slot = slots.data?.find((item) => item.id === log.slot_id);
                        return (
                          <tr key={log.id}>
                            <td>{formatDate(log.date, lang)}</td>
                            <td>{resourceName(resources.find((r) => r.id === log.resource_id))}</td>
                            <td className="col-num">{formatHours(log.hours, lang)} h</td>
                            <td>{slot ? `${formatDate(slot.start_date, lang)} → ${formatDate(slot.end_date, lang)}` : '—'}</td>
                            <td>{log.notes ?? '—'}</td>
                            <td className="col-actions">
                              {acceptsWork && canDeleteLog && (
                                <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void deleteLog(log)} aria-label={t('timeLogs.delete')}>
                                  <Icon name="trash" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            }
          </AsyncContent>
        </div>
      )}

      {canReadAttachments && <AttachmentsPanel project={project} open={projectOpen} onFail={fail} taskId={task.id} />}
      <TaskComments taskId={task.id} projectOpen={projectOpen} />
      <ReportPanel kind="tasks" id={task.id} />

      {editing && (
        <TaskDialog
          project={project}
          task={task}
          revisions={data.revisions}
          folders={data.folders}
          milestones={data.milestones}
          tasks={data.tasks}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            setTask(updated);
            setEditing(false);
            // Il salvataggio può aver spostato le date di altri task collegati
            void state.reload();
          }}
        />
      )}
      {slotDialog && (
        <SlotDialog
          task={task}
          resources={resources.filter((r) => !r.hidden || (slotDialog !== 'new' && r.id === slotDialog.resource_id))}
          slot={slotDialog === 'new' ? null : slotDialog}
          draft={slotDialog === 'new' ? { resourceId: null, startDate: task.start_date ?? todayISO(), endDate: task.start_date ?? todayISO(), suggestedHours: task.unallocated_hours || null } : undefined}
          onClose={() => setSlotDialog(null)}
          onSaved={(result) => {
            setTask(result.task);
            slots.setData((list) => {
              const current = list ?? [];
              const next = current.some((item) => item.id === result.slot.id) ? current.map((item) => (item.id === result.slot.id ? result.slot : item)) : [...current, result.slot];
              return next.sort((a, b) => a.start_date.localeCompare(b.start_date));
            });
            announceSlotResult(slotDialog === 'new' ? 'slots.created' : 'slots.updated', result.warnings);
            setSlotDialog(null);
          }}
          onDeleted={(result, slot) => {
            setTask(result.task);
            slots.setData((list) => list?.filter((item) => item.id !== slot.id));
            toast.success(t('slots.deleted'));
            setSlotDialog(null);
          }}
        />
      )}
    </section>
  );
}
