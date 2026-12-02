import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TASK_STATUSES, type TaskStatus } from '../../api/types';
import { Checkbox, DeadlineBadge, EmptyState, ErrorState, Loading, PageHeader, TaskStatusBadge } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n, type MessageKey } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { formatDate, formatHours, todayISO } from '../../lib/dates';
import { userLabel } from '../../lib/format';
import { canChangeStatus } from '../../lib/kanban';
import { SECTION } from '../../lib/permissions';
import type { DeadlineStatus } from '../../lib/progress';
import { buildReviewRows, filterReviewRows, REVIEW_SORT_KEYS, sortReviewRows, toggleSort, type ReviewSort, type ReviewSortKey } from '../../lib/review';
import { useStatusChange } from '../../lib/useStatusChange';
import { useAuthStore, useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { useLookup } from '../../stores/lookups';

const DEADLINE_FILTERS: DeadlineStatus[] = ['on_track', 'at_risk', 'late', 'no_deadline', 'closed'];
const COLUMN_LABEL: Record<ReviewSortKey, MessageKey> = {
  name: 'review.col.task',
  project: 'review.col.project',
  status: 'review.col.status',
  owner: 'review.col.owner',
  due: 'review.col.due',
  planned: 'review.col.planned',
  logged: 'review.col.logged',
  remaining: 'review.col.remaining',
  completion: 'review.col.completion',
  excess: 'review.col.excess',
};
const NUMERIC = new Set<ReviewSortKey>(['planned', 'logged', 'remaining', 'completion', 'excess']);

/**
 * Revisione attività (interpretazione): tabella di tutti i task per controllare lo stato di avanzamento — stato,
 * responsabile, scadenza, ore pianificate/consuntivate/residue, completamento, eccedenza e stato rispetto alla scadenza
 * (stessa regola della scheda task) — con filtri, ordinamento per colonna e cambio rapido di stato.
 */
export function TaskReviewPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.review') }]);
  const [params, setParams] = useSearchParams();
  const board = useBoardData();
  const canUpdate = useCan(SECTION.tasks, 'update');
  const me = useAuthStore((state) => state.user);
  const usersLookup = useLookup('users');
  const users = useMemo(() => usersLookup ?? [], [usersLookup]);
  const { move, busy } = useStatusChange();
  const [sort, setSort] = useState<ReviewSort>({ key: 'due', direction: 'asc' });
  const today = todayISO();
  const data = board.data;

  const num = (key: string) => (params.get(key) ? Number(params.get(key)) : null);
  const status = params.get('status') as TaskStatus | null;
  const deadline = params.get('deadline') as DeadlineStatus | null;
  const filters = {
    projectId: num('project'),
    status: TASK_STATUSES.includes(status as TaskStatus) ? status : null,
    ownerId: num('owner'),
    deadline: DEADLINE_FILTERS.includes(deadline as DeadlineStatus) ? deadline : null,
    overPlannedOnly: params.get('over') === '1',
    q: params.get('q') ?? '',
  };
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => (data ? buildReviewRows(data.tasks, data.projects, data.slots, today) : []), [data, today]);
  const { projectId, status: statusFilter, ownerId, deadline: deadlineFilter, overPlannedOnly, q } = filters;
  const shown = useMemo(
    () =>
      sortReviewRows(
        filterReviewRows(rows, { projectId, status: statusFilter, ownerId, deadline: deadlineFilter, overPlannedOnly, q }),
        sort,
        (id) => (id === null ? '' : userLabel(id, users, me)),
      ),
    [rows, projectId, statusFilter, ownerId, deadlineFilter, overPlannedOnly, q, sort, users, me],
  );
  const ownerIds = useMemo(() => [...new Set((data?.tasks ?? []).map((task) => task.task_owner_id).filter((id): id is number => id !== null))], [data?.tasks]);
  const h = (value: number) => formatHours(value, lang);

  return (
    <section className="review-page">
      <PageHeader title={t('nav.review')} subtitle={t('review.subtitle')} />
      <div className="toolbar" role="group" aria-label={t('review.filters')}>
        <input type="search" value={filters.q} onChange={(e) => setParam('q', e.target.value || null)} placeholder={t('common.search')} aria-label={t('common.search')} data-testid="review-search" />
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={filters.projectId ?? ''} onChange={(e) => setParam('project', e.target.value || null)} data-testid="review-filter-project">
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('common.status')}</span>
          <select value={filters.status ?? ''} onChange={(e) => setParam('status', e.target.value || null)} data-testid="review-filter-status">
            <option value="">{t('common.all')}</option>
            {TASK_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`taskStatus.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('review.col.owner')}</span>
          <select key={ownerIds.length} value={filters.ownerId ?? ''} onChange={(e) => setParam('owner', e.target.value || null)}>
            <option value="">{t('common.all')}</option>
            {ownerIds.map((id) => (
              <option key={id} value={id}>
                {userLabel(id, users, me)}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('review.schedule')}</span>
          <select value={filters.deadline ?? ''} onChange={(e) => setParam('deadline', e.target.value || null)} data-testid="review-filter-deadline">
            <option value="">{t('common.all')}</option>
            {DEADLINE_FILTERS.map((value) => (
              <option key={value} value={value}>
                {t(`deadline.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <Checkbox label={t('review.overOnly')} checked={filters.overPlannedOnly} onChange={(value) => setParam('over', value ? '1' : null)} />
        <button type="button" className="btn btn-sm" onClick={() => void board.reload()} disabled={board.loading} aria-label={t('common.refresh')} title={t('common.refresh')}>
          <Icon name="refresh" />
        </button>
      </div>

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyState>{t('review.empty')}</EmptyState>
      ) : (
        <>
          <p className="text-muted text-small" data-testid="review-count">
            {t('review.count', { count: shown.length })}
          </p>
          <div className="table-wrap">
            <table className="table review-table" data-testid="review-table">
              <thead>
                <tr>
                  {REVIEW_SORT_KEYS.map((key) => {
                    const active = sort.key === key;
                    return (
                      <th key={key} scope="col" className={NUMERIC.has(key) ? 'col-num' : undefined} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className="sort-button" onClick={() => setSort(toggleSort(sort, key))} data-testid={`review-sort-${key}`}>
                          {t(COLUMN_LABEL[key])}
                          {active && <Icon name={sort.direction === 'asc' ? 'chevron-up' : 'chevron-down'} size={12} />}
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col">{t('review.schedule')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ task, project, deadline: scheduleStatus }) => {
                  const editable = canChangeStatus(project, canUpdate);
                  return (
                    <tr key={task.id} data-testid={`review-row-${task.id}`} className={task.over_planned ? 'row-excess' : undefined}>
                      <th scope="row">
                        <Link to={`/projects/${task.project_id}/tasks/${task.id}`}>{task.name}</Link>
                      </th>
                      <td>{project?.name ?? `#${task.project_id}`}</td>
                      <td>
                        {editable ? (
                          <select
                            className="select-inline"
                            value={task.status}
                            disabled={busy.has(task.id)}
                            onChange={(e) => void move(task, e.target.value as TaskStatus)}
                            aria-label={t('kanban.changeStatus', { name: task.name })}
                            data-testid={`review-status-${task.id}`}
                          >
                            {TASK_STATUSES.map((value) => (
                              <option key={value} value={value}>
                                {t(`taskStatus.${value}`)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <TaskStatusBadge status={task.status} />
                        )}
                      </td>
                      <td>{task.task_owner_id !== null ? userLabel(task.task_owner_id, users, me) : '—'}</td>
                      <td>{formatDate(task.due_date, lang)}</td>
                      <td className="col-num">{h(task.planned_hours)}</td>
                      <td className="col-num">{h(task.logged_hours)}</td>
                      <td className="col-num">{h(task.remaining_hours)}</td>
                      <td className="col-num">{task.completion_pct}%</td>
                      <td className="col-num">{task.over_planned ? <strong className="excess-label">+{h(task.excess_hours)}</strong> : '—'}</td>
                      <td>
                        <DeadlineBadge status={scheduleStatus} />
                        {scheduleStatus === 'closed' && <span className="text-muted text-small">{t('deadline.closed')}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
