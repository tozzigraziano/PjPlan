import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { issuesApi, projectsApi } from '../../../api/endpoints';
import { ISSUE_SEVERITIES, ISSUE_SOURCES, ISSUE_STATUSES, type Issue, type IssueSeverity, type IssueSource, type IssueStatus, type Task } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Markdown } from '../../../components/Markdown';
import { MarkdownTextarea } from '../../../components/MarkdownTextarea';
import { Modal } from '../../../components/Modal';
import { AsyncContent, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { confirmDialog } from '../../../lib/confirm';
import { formatDate } from '../../../lib/dates';
import { userLabel } from '../../../lib/format';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useAuthStore, useCan } from '../../../stores/auth';
import { useLookup } from '../../../stores/lookups';
import { toast } from '../../../stores/toast';
import { numberOrNull, textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';

function useAssignableUsers() {
  const me = useAuthStore((state) => state.user);
  const users = (useLookup('users') ?? []).filter((user) => user.is_active);
  return users.length > 0 || !me ? users : [me];
}

function IssueDialog({
  projectId,
  issue,
  onClose,
  onSaved,
  onFail,
}: {
  projectId: number;
  issue: Issue | null;
  onClose: () => void;
  onSaved: (issue: Issue) => void;
  onFail: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const users = useAssignableUsers();
  const [title, setTitle] = useState(issue?.title ?? '');
  const [description, setDescription] = useState(issue?.description ?? '');
  const [source, setSource] = useState<IssueSource>(issue?.source ?? 'client');
  const [severity, setSeverity] = useState<IssueSeverity>(issue?.severity ?? 'media');
  const [status, setStatus] = useState<IssueStatus>(issue?.status ?? 'aperta');
  const [assignee, setAssignee] = useState(issue?.assigned_to_user_id != null ? String(issue.assigned_to_user_id) : '');
  const [dueDate, setDueDate] = useState(issue?.due_date ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: title.trim(),
        description: textOrNull(description),
        source,
        severity,
        status,
        assigned_to_user_id: assignee ? Number(assignee) : null,
        due_date: dueDate || null,
      };
      const saved = issue ? await issuesApi.update(projectId, issue.id, body) : await issuesApi.create(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={issue ? t('issues.edit') : t('issues.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <Field label={t('issues.titleLabel')} className="span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </Field>
          <Field label={t('issues.source')}>
            <select value={source} onChange={(e) => setSource(e.target.value as IssueSource)}>
              {ISSUE_SOURCES.map((value) => (
                <option key={value} value={value}>
                  {t(`issueSource.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('issues.severity')}>
            <select value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)}>
              {ISSUE_SEVERITIES.map((value) => (
                <option key={value} value={value}>
                  {t(`issueSeverity.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('common.status')}>
            <select value={status} onChange={(e) => setStatus(e.target.value as IssueStatus)}>
              {ISSUE_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`issueStatus.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('issues.dueDate')}>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label={t('issues.assignee')} className="span-2">
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">{t('common.none')}</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.email}
                </option>
              ))}
              {issue?.assigned_to_user_id != null && !users.some((user) => user.id === issue.assigned_to_user_id) && (
                <option value={issue.assigned_to_user_id}>#{issue.assigned_to_user_id}</option>
              )}
            </select>
          </Field>
          <Field label={t('common.description')} className="span-2" hint={t('common.markdownHint')}>
            <MarkdownTextarea value={description} onValueChange={setDescription} rows={4} maxLength={100000} />
          </Field>
        </div>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function CreateTaskDialog({ issue, onClose, onCreated, onFail }: { issue: Issue; onClose: () => void; onCreated: (issue: Issue, task: Task) => void; onFail: (error: unknown) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(issue.title);
  const [hours, setHours] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body: Record<string, unknown> = { name: name.trim() };
      const planned = numberOrNull(hours);
      if (planned !== null) body.planned_hours = planned;
      const result = await issuesApi.createTask(issue.id, body);
      toast.success(t('issues.taskCreated'));
      onCreated(result.issue, result.task);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('issues.createTask')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <p className="text-muted text-small">{t('issues.createTaskHint')}</p>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('tasks.plannedHours')}>
          <input type="number" min={0} step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function LinkTaskDialog({ issue, tasks, onClose, onLinked, onFail }: { issue: Issue; tasks: Task[]; onClose: () => void; onLinked: (issue: Issue) => void; onFail: (error: unknown) => void }) {
  const { t } = useI18n();
  const [taskId, setTaskId] = useState(issue.linked_task_id != null ? String(issue.linked_task_id) : '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!taskId) return;
    setBusy(true);
    try {
      onLinked(await issuesApi.linkTask(issue.id, Number(taskId)));
      toast.success(t('issues.taskLinked'));
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('issues.linkTask')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('issues.linkedTask')}>
          <select value={taskId} onChange={(e) => setTaskId(e.target.value)} required>
            <option value="">{t('common.choose')}</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.name}
              </option>
            ))}
          </select>
        </Field>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** Segnalazioni cliente/interne del progetto, con assegnazione e creazione/collegamento di un task. */
export function IssuesTab({ project, open, onFail }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const me = useAuthStore((state) => state.user);
  const users = useLookup('users') ?? [];
  const canCreate = useCan(SECTION.issues, 'create') && open;
  const canUpdate = useCan(SECTION.issues, 'update') && open;
  const canDelete = useCan(SECTION.issues, 'delete') && open;
  const canCreateTask = useCan(SECTION.tasks, 'create') && canUpdate;
  const canReadTasks = useCan(SECTION.tasks);
  const state = useAsync(() => issuesApi.list(project.id), [project.id]);
  const tasks = useAsync(() => (canReadTasks ? projectsApi.tasks(project.id) : Promise.resolve([])), [project.id, canReadTasks]);
  const [filter, setFilter] = useState<IssueStatus | ''>('');
  const [dialog, setDialog] = useState<Issue | 'new' | null>(null);
  const [createTaskFor, setCreateTaskFor] = useState<Issue | null>(null);
  const [linkFor, setLinkFor] = useState<Issue | null>(null);

  const replace = (issue: Issue) =>
    state.setData((list) => {
      const current = list ?? [];
      return current.some((entry) => entry.id === issue.id) ? current.map((entry) => (entry.id === issue.id ? issue : entry)) : [...current, issue];
    });

  const remove = async (issue: Issue) => {
    if (!(await confirmDialog({ title: t('issues.delete'), message: t('common.deleteConfirm', { name: issue.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await issuesApi.remove(project.id, issue.id);
      state.setData((list) => list?.filter((entry) => entry.id !== issue.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  const unlink = async (issue: Issue) => {
    try {
      replace(await issuesApi.linkTask(issue.id, null));
      toast.success(t('issues.taskUnlinked'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid="tab-issues">
      <div className="panel-header">
        <h2>{t('issues.title')}</h2>
        <div className="panel-tools">
          <label className="inline-field">
            <span>{t('common.status')}</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value as IssueStatus | '')}>
              <option value="">{t('common.all')}</option>
              {ISSUE_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`issueStatus.${value}`)}
                </option>
              ))}
            </select>
          </label>
          {canCreate && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="issue-new">
              <Icon name="plus" /> {t('issues.new')}
            </button>
          )}
        </div>
      </div>
      <AsyncContent state={state}>
        {(all) => {
          const list = filter ? all.filter((issue) => issue.status === filter) : all;
          return list.length === 0 ? (
            <EmptyState>{t('issues.empty')}</EmptyState>
          ) : (
            <ul className="record-list">
              {list.map((issue) => {
                const linked = issue.linked_task_id != null ? tasks.data?.find((task) => task.id === issue.linked_task_id) : undefined;
                return (
                  <li key={issue.id} className="record" data-testid={`issue-${issue.id}`}>
                    <div className="record-head">
                      <strong>{issue.title}</strong>
                      <span className={`badge badge-severity-${issue.severity}`}>{t(`issueSeverity.${issue.severity}`)}</span>
                      <span className={`badge badge-issue-${issue.status}`}>{t(`issueStatus.${issue.status}`)}</span>
                      <span className="badge badge-neutral">{t(`issueSource.${issue.source}`)}</span>
                      <span className="push-left">
                        <EditDeleteButtons name={issue.title} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setDialog(issue)} onDelete={() => void remove(issue)} />
                      </span>
                    </div>
                    {issue.description && <Markdown source={issue.description} />}
                    <dl className="record-meta">
                      <div>
                        <dt>{t('issues.assignee')}</dt>
                        <dd>{userLabel(issue.assigned_to_user_id, users, me)}</dd>
                      </div>
                      <div>
                        <dt>{t('issues.dueDate')}</dt>
                        <dd>{formatDate(issue.due_date, lang)}</dd>
                      </div>
                      <div>
                        <dt>{t('issues.linkedTask')}</dt>
                        <dd data-testid={`issue-${issue.id}-task`}>
                          {issue.linked_task_id != null ? (
                            <Link to={`/projects/${project.id}/tasks/${issue.linked_task_id}`} className="strong-link">
                              <Icon name="link" size={14} /> {linked?.name ?? `#${issue.linked_task_id}`}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </dd>
                      </div>
                    </dl>
                    {canUpdate && (
                      <div className="record-actions">
                        {issue.linked_task_id == null ? (
                          <>
                            {canCreateTask && (
                              <button type="button" className="btn btn-sm" onClick={() => setCreateTaskFor(issue)} data-testid={`issue-${issue.id}-create-task`}>
                                <Icon name="plus" /> {t('issues.createTask')}
                              </button>
                            )}
                            {canReadTasks && (
                              <button type="button" className="btn btn-sm" onClick={() => setLinkFor(issue)}>
                                <Icon name="link" /> {t('issues.linkTask')}
                              </button>
                            )}
                          </>
                        ) : (
                          <button type="button" className="btn btn-sm" onClick={() => void unlink(issue)}>
                            {t('issues.unlinkTask')}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }}
      </AsyncContent>
      {dialog && (
        <IssueDialog
          projectId={project.id}
          issue={dialog === 'new' ? null : dialog}
          onClose={() => setDialog(null)}
          onFail={onFail}
          onSaved={(saved) => {
            replace(saved);
            setDialog(null);
          }}
        />
      )}
      {createTaskFor && (
        <CreateTaskDialog
          issue={createTaskFor}
          onClose={() => setCreateTaskFor(null)}
          onFail={onFail}
          onCreated={(issue, task) => {
            replace(issue);
            tasks.setData((list) => [...(list ?? []), task]);
            setCreateTaskFor(null);
          }}
        />
      )}
      {linkFor && (
        <LinkTaskDialog
          issue={linkFor}
          tasks={tasks.data ?? []}
          onClose={() => setLinkFor(null)}
          onFail={onFail}
          onLinked={(issue) => {
            replace(issue);
            setLinkFor(null);
          }}
        />
      )}
    </div>
  );
}
