import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TASK_STATUSES } from '../../api/types';
import type { TaskStatus } from '../../api/types';
import { Icon } from '../../components/Icon';
import { TaskBars } from '../../components/TaskBars';
import { DeadlineBadge, EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { formatDate, todayISO } from '../../lib/dates';
import { userLabel } from '../../lib/format';
import { canChangeStatus, filterKanbanTasks, groupByStatus, KANBAN_COLUMNS } from '../../lib/kanban';
import { SECTION } from '../../lib/permissions';
import { buildReviewRows } from '../../lib/review';
import { useStatusChange } from '../../lib/useStatusChange';
import { useAuthStore, useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { resourceName, useLookup } from '../../stores/lookups';

/**
 * Bacheca Kanban per stato del task. Il cambio di stato (PUT /tasks/:id) è ottimistico con rollback: trascinando la
 * scheda su un'altra colonna (HTML5 nativo) oppure, da tastiera, con il selettore "Stato" della scheda. Gli errori
 * del backend (PROJECT_CLOSED, TASK_NOT_EDITABLE, ...) riportano la scheda dov'era e mostrano un toast.
 */
export function KanbanPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.kanban') }]);
  const [params, setParams] = useSearchParams();
  const board = useBoardData();
  const canUpdate = useCan(SECTION.tasks, 'update');
  const me = useAuthStore((state) => state.user);
  const users = useLookup('users') ?? [];
  const dragRef = useRef<number | null>(null);
  const { move, busy } = useStatusChange();
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);
  const today = todayISO();
  const data = board.data;

  const num = (key: string) => (params.get(key) ? Number(params.get(key)) : null);
  const projectId = num('project');
  const ownerId = num('owner');
  const resourceId = num('resource');
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const projectsById = useMemo(() => new Map((data?.projects ?? []).map((project) => [project.id, project])), [data?.projects]);
  const tasks = useMemo(() => (data ? filterKanbanTasks(data.tasks, data.slots, { projectId, ownerId, resourceId }) : []), [data, projectId, ownerId, resourceId]);
  const columns = useMemo(() => groupByStatus(tasks), [tasks]);
  const deadlines = useMemo(
    () => new Map(buildReviewRows(tasks, data?.projects ?? [], data?.slots ?? [], today).map((row) => [row.task.id, row.deadline])),
    [tasks, data?.projects, data?.slots, today],
  );
  const ownerIds = useMemo(() => [...new Set((data?.tasks ?? []).map((task) => task.task_owner_id).filter((id): id is number => id !== null))], [data?.tasks]);

  return (
    <section className="kanban-page">
      <PageHeader title={t('nav.kanban')} subtitle={canUpdate ? t('kanban.subtitle') : t('kanban.subtitleReadOnly')} />
      <div className="toolbar" role="group" aria-label={t('kanban.filters')}>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={projectId ?? ''} onChange={(e) => setParam('project', e.target.value)} data-testid="kanban-filter-project">
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
                {project.status === 'closed' ? ` (${t('projectStatus.closed')})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('kanban.owner')}</span>
          <select key={ownerIds.length} value={ownerId ?? ''} onChange={(e) => setParam('owner', e.target.value)} data-testid="kanban-filter-owner">
            <option value="">{t('common.all')}</option>
            {ownerIds.map((id) => (
              <option key={id} value={id}>
                {userLabel(id, users, me)}
              </option>
            ))}
          </select>
        </label>
        {(data?.resources.length ?? 0) > 0 && (
          <label className="inline-field">
            <span>{t('kanban.resource')}</span>
            <select key={data?.resources.length ?? 0} value={resourceId ?? ''} onChange={(e) => setParam('resource', e.target.value)} data-testid="kanban-filter-resource">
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

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : tasks.length === 0 ? (
        <EmptyState>{t('kanban.empty')}</EmptyState>
      ) : (
        <div className="kanban-board" data-testid="kanban-board">
          {KANBAN_COLUMNS.map((status) => (
            <section
              key={status}
              className={overColumn === status ? 'kanban-column drag-over' : 'kanban-column'}
              aria-labelledby={`kanban-col-${status}`}
              data-testid={`kanban-col-${status}`}
              onDragOver={
                canUpdate
                  ? (event) => {
                      if (dragRef.current === null) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setOverColumn(status);
                    }
                  : undefined
              }
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverColumn((current) => (current === status ? null : current));
              }}
              onDrop={
                canUpdate
                  ? (event) => {
                      event.preventDefault();
                      setOverColumn(null);
                      const task = tasks.find((item) => item.id === dragRef.current);
                      dragRef.current = null;
                      if (task && canChangeStatus(projectsById.get(task.project_id), canUpdate)) void move(task, status);
                    }
                  : undefined
              }
            >
              <h2 id={`kanban-col-${status}`} className="kanban-column-title">
                <span className={`badge badge-task-${status}`}>{t(`taskStatus.${status}`)}</span>
                <span className="text-muted" data-testid={`kanban-count-${status}`}>
                  {columns[status].length}
                </span>
              </h2>
              <ul className="kanban-cards">
                {columns[status].length === 0 && <li className="kanban-empty text-muted text-small">{t('kanban.emptyColumn')}</li>}
                {columns[status].map((task) => {
                  const project = projectsById.get(task.project_id);
                  const editable = canChangeStatus(project, canUpdate);
                  return (
                    <li
                      key={task.id}
                      className={['kanban-card', editable ? 'draggable' : '', busy.has(task.id) ? 'is-busy' : ''].join(' ')}
                      draggable={editable}
                      onDragStart={(event) => {
                        dragRef.current = task.id;
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', `task:${task.id}`);
                      }}
                      onDragEnd={() => {
                        dragRef.current = null;
                        setOverColumn(null);
                      }}
                      data-testid={`kanban-card-${task.id}`}
                      aria-busy={busy.has(task.id)}
                    >
                      <div className="kanban-card-head">
                        {editable && <Icon name="grip" size={14} className="grip" />}
                        <Link to={`/projects/${task.project_id}/tasks/${task.id}`} className="strong-link">
                          {task.name}
                        </Link>
                      </div>
                      <p className="text-muted text-small">
                        <Icon name="folder" size={12} /> {project?.name ?? `#${task.project_id}`}
                        {project?.status === 'closed' && <Icon name="lock" size={12} className="lock-inline" />}
                        {task.task_owner_id !== null && ` · ${userLabel(task.task_owner_id, users, me)}`}
                      </p>
                      <p className="text-small">
                        {task.due_date && `${t('tasks.dueShort', { date: formatDate(task.due_date, lang) })} `}
                        <DeadlineBadge status={deadlines.get(task.id) ?? 'closed'} />
                      </p>
                      <TaskBars task={task} compact />
                      <label className="kanban-status">
                        <select
                          value={task.status}
                          disabled={!editable || busy.has(task.id)}
                          onChange={(e) => void move(task, e.target.value as TaskStatus)}
                          aria-label={t('kanban.changeStatus', { name: task.name })}
                          data-testid={`kanban-status-${task.id}`}
                        >
                          {TASK_STATUSES.map((value) => (
                            <option key={value} value={value}>
                              {t(`taskStatus.${value}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
