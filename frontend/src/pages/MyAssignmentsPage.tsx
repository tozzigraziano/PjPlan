import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Task } from '../api/types';
import { Icon } from '../components/Icon';
import { useBreadcrumbs } from '../lib/breadcrumbs';
import { TaskBars } from '../components/TaskBars';
import { TimeLogForm } from '../components/TimeLogForm';
import { DeadlineBadge, EmptyState, ErrorState, Loading, PageHeader, TaskStatusBadge } from '../components/ui';
import { useI18n } from '../i18n';
import { formatDate, formatHours, todayISO } from '../lib/dates';
import { SECTION } from '../lib/permissions';
import { deadlineStatus, taskWindow } from '../lib/progress';
import { useAuthStore, useCan } from '../stores/auth';
import { useBoard } from './planning/usePlanningData';

const CLOSED_TASK = ['completed', 'cancelled'];

/** Vista dedicata alla risorsa: i propri slot raggruppati per task, con registrazione rapida delle ore. */
export function MyAssignmentsPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.my') }]);
  const me = useAuthStore((s) => s.user);
  const canLog = useCan(SECTION.timeLogs, 'create');
  const board = useBoard();
  const [scope, setScope] = useState<'upcoming' | 'all'>('upcoming');
  const [logging, setLogging] = useState<number | null>(null);
  const today = todayISO();

  const resourceId = me?.resource_id ?? null;
  const groups = useMemo(() => {
    const data = board.data;
    if (!data || resourceId === null) return [];
    const own = data.slots.filter((slot) => slot.resource_id === resourceId && (scope === 'all' || slot.end_date >= today));
    const byTask = new Map<number, typeof own>();
    for (const slot of own) byTask.set(slot.task_id, [...(byTask.get(slot.task_id) ?? []), slot]);
    return [...byTask.entries()]
      .map(([taskId, slots]) => ({
        task: data.tasks.find((task) => task.id === taskId)!,
        project: data.projects.find((project) => project.id === data.tasks.find((task) => task.id === taskId)?.project_id),
        slots: slots.sort((a, b) => a.start_date.localeCompare(b.start_date)),
      }))
      .filter((group) => group.task)
      .sort((a, b) => a.slots[0].start_date.localeCompare(b.slots[0].start_date));
  }, [board.data, resourceId, scope, today]);

  const updateTask = (task: Task) =>
    board.setData((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item.id === task.id ? task : item)) } : current));

  if (!me?.resource_id) {
    return (
      <section>
        <PageHeader title={t('nav.my')} />
        <EmptyState>{t('my.notLinked')}</EmptyState>
      </section>
    );
  }

  return (
    <section>
      <PageHeader title={t('nav.my')} subtitle={t('my.subtitle')} />
      <div className="toolbar">
        <div className="segmented" role="group" aria-label={t('my.scope')}>
          <button type="button" aria-pressed={scope === 'upcoming'} className={scope === 'upcoming' ? 'active' : undefined} onClick={() => setScope('upcoming')}>
            {t('my.upcoming')}
          </button>
          <button type="button" aria-pressed={scope === 'all'} className={scope === 'all' ? 'active' : undefined} onClick={() => setScope('all')}>
            {t('common.all')}
          </button>
        </div>
      </div>
      {board.error ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !board.data ? (
        <Loading />
      ) : groups.length === 0 ? (
        <EmptyState>{t('my.empty')}</EmptyState>
      ) : (
        <ul className="card-list my-list">
          {groups.map(({ task, project, slots }) => {
            const editable = project?.status === 'open' && !CLOSED_TASK.includes(task.status);
            const win = taskWindow(task, slots);
            return (
              <li key={task.id} className="card" data-testid={`my-task-${task.id}`}>
                <div className="panel-header">
                  <div>
                    <Link to={`/projects/${task.project_id}/tasks/${task.id}`} className="strong-link card-title">
                      {task.name}
                    </Link>
                    <p className="text-muted text-small">
                      <Icon name="folder" size={12} /> {project?.name} · <TaskStatusBadge status={task.status} />{' '}
                      <DeadlineBadge status={deadlineStatus(task, today, win.plannedEnd)} />
                      {task.due_date && ` · ${t('tasks.dueShort', { date: formatDate(task.due_date, lang) })}`}
                    </p>
                  </div>
                  {canLog && editable && (
                    <button type="button" className="btn btn-sm btn-primary" aria-expanded={logging === task.id} onClick={() => setLogging(logging === task.id ? null : task.id)}>
                      <Icon name="clock" /> {t('my.logHours')}
                    </button>
                  )}
                </div>
                <TaskBars task={task} compact />
                <ul className="slot-chips" aria-label={t('slots.title')}>
                  {slots.map((slot) => (
                    <li key={slot.id} className={slot.start_date <= today && today <= slot.end_date ? 'chip active' : 'chip'}>
                      <Icon name="calendar" size={12} /> {formatDate(slot.start_date, lang)} → {formatDate(slot.end_date, lang)} · {formatHours(slot.allocated_hours, lang)} h
                    </li>
                  ))}
                </ul>
                {logging === task.id && (
                  <TimeLogForm
                    task={task}
                    slots={slots}
                    disabled={false}
                    onSaved={(_log, updated) => {
                      updateTask(updated);
                      setLogging(null);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
