import { useState, type MutableRefObject } from 'react';
import { Link } from 'react-router-dom';
import type { Project, Task } from '../../api/types';
import { Icon } from '../../components/Icon';
import { TaskBars } from '../../components/TaskBars';
import { DeadlineBadge, EmptyState } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDate, todayISO } from '../../lib/dates';
import { matchesKeywords, searchKeywords } from '../../lib/planningFilters';
import { deadlineStatus } from '../../lib/progress';
import type { DragPayload } from './PlannerGrid';

interface TaskPanelProps {
  tasks: Task[];
  projectsById: Map<number, Project>;
  /** Testo di ricerca per task (dati del task, progetto, codici e cliente); vedi lib/planningFilters. */
  searchIndex: Map<number, string>;
  /** Nome del cliente per progetto, mostrato sulla scheda. */
  clientNames: Map<number, string>;
  canAssign: boolean;
  dragRef: MutableRefObject<DragPayload | null>;
  onAssign: (task: Task) => void;
}

/** Task con ore ancora da assegnare: si trascinano sulle corsie oppure si assegnano da tastiera con "Assegna…". */
export function TaskPanel({ tasks, projectsById, searchIndex, clientNames, canAssign, dragRef, onAssign }: TaskPanelProps) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const today = todayISO();
  // Parole chiave multiple (tutte presenti, ordine libero), senza distinzione di maiuscole/accenti
  const keywords = searchKeywords(q);
  const visible = tasks.filter((task) => matchesKeywords(searchIndex.get(task.id) ?? task.name, keywords));

  return (
    <aside className="task-panel" aria-labelledby="task-panel-title">
      <h2 id="task-panel-title">
        {t('planner.unallocatedTasks')} <span className="count">{tasks.length}</span>
      </h2>
      <p className="text-muted text-small">{canAssign ? t('planner.dragHint') : t('planner.readOnlyHint')}</p>
      <input type="search" placeholder={t('common.search')} aria-label={t('planner.searchTasks')} title={t('planner.searchHint')} data-testid="task-panel-search" value={q} onChange={(e) => setQ(e.target.value)} />
      {visible.length === 0 ? (
        <EmptyState>{keywords.length > 0 && tasks.length > 0 ? t('planner.noSearchResults') : t('planner.noUnallocated')}</EmptyState>
      ) : (
        <ul className="task-cards">
          {visible.map((task) => {
            const project = projectsById.get(task.project_id);
            return (
              <li
                key={task.id}
                className={canAssign ? 'task-card draggable' : 'task-card'}
                draggable={canAssign}
                onDragStart={(event) => {
                  dragRef.current = { kind: 'task', taskId: task.id };
                  event.dataTransfer.effectAllowed = 'copy';
                  event.dataTransfer.setData('text/plain', `task:${task.id}`);
                }}
                onDragEnd={() => (dragRef.current = null)}
                data-testid={`task-card-${task.id}`}
              >
                <div className="task-card-head">
                  {canAssign && <Icon name="grip" className="grip" />}
                  <Link to={`/projects/${task.project_id}/tasks/${task.id}`} className="strong-link" draggable={false}>
                    {task.name}
                  </Link>
                </div>
                <p className="text-muted text-small">
                  {project?.code ? `${project.code} · ` : ''}
                  {project?.name}
                  {clientNames.get(task.project_id) && <span data-testid={`task-card-client-${task.id}`}> — {clientNames.get(task.project_id)}</span>}
                  {task.due_date && ` · ${t('tasks.dueShort', { date: formatDate(task.due_date, lang) })}`}{' '}
                  <DeadlineBadge status={deadlineStatus(task, today)} />
                </p>
                <TaskBars task={task} compact />
                {canAssign && (
                  <button type="button" className="btn btn-sm" onClick={() => onAssign(task)}>
                    <Icon name="calendar" /> {t('planner.assign')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
