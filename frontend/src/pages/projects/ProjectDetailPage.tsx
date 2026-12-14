import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { projectsApi, tasksApi, templatesApi, utilsApi } from '../../api/endpoints';
import type { Milestone, Project, Revision, Task, TemplateMilestone, TemplateTask } from '../../api/types';
import { confirmDialog, promptDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { Markdown } from '../../components/Markdown';
import { ReportPanel } from '../../components/ReportPanel';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { Modal } from '../../components/Modal';
import { TaskBars } from '../../components/TaskBars';
import {
  AsyncContent,
  Checkbox,
  ClosedBanner,
  DeadlineBadge,
  EmptyState,
  Field,
  PageHeader,
  ProjectStatusBadge,
  TaskStatusBadge,
} from '../../components/ui';
import { useI18n } from '../../i18n';
import { diffDays, formatDate, formatHours, todayISO } from '../../lib/dates';
import { isApiError, notifyError } from '../../lib/errors';
import { userLabel } from '../../lib/format';
import { SECTION } from '../../lib/permissions';
import { resolveProjectTab, visibleProjectTabs } from '../../lib/projectTabs';
import { deadlineStatus } from '../../lib/progress';
import { conflictNames, hasLinks, linkSummary, recalcOutcome, type LinkSummary } from '../../lib/taskLinks';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';
import { CopyProjectDialog } from './CopyProjectDialog';
import { ProjectDialog } from './ProjectDialog';
import { ProjectResourcesPanel } from './ProjectResourcesPanel';
import { AttachmentsPanel } from './tabs/AttachmentsTab';
import { CommentsTab } from './tabs/CommentsTab';
import { InterventionsTab } from './tabs/InterventionsTab';
import { IssuesTab } from './tabs/IssuesTab';
import { MeetingsTab } from './tabs/MeetingsTab';
import { OffersTab } from './tabs/OffersTab';
import { UpdatesTab } from './tabs/UpdatesTab';
import { TaskDialog } from './TaskDialog';

const byOrder = (a: Task, b: Task) => a.sort_order - b.sort_order || a.id - b.id;

function RevisionDialog({ projectId, revision, onClose, onSaved }: { projectId: number; revision: Revision | null; onClose: () => void; onSaved: (r: Revision) => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState(revision?.code ?? '');
  const [title, setTitle] = useState(revision?.title ?? '');
  const [notes, setNotes] = useState(revision?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { code, title: title.trim() || null, notes: notes.trim() || null };
      const saved = revision ? await projectsApi.updateRevision(projectId, revision.id, body) : await projectsApi.createRevision(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={revision ? t('revisions.edit') : t('revisions.new')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('revisions.code')}>
          <input value={code} onChange={(e) => setCode(e.target.value)} required maxLength={50} />
        </Field>
        <Field label={t('revisions.titleLabel')}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </Field>
        <Field label={t('common.notes')}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MilestoneDialog({ projectId, milestone, onClose, onSaved }: { projectId: number; milestone: Milestone | null; onClose: () => void; onSaved: (m: Milestone) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(milestone?.name ?? '');
  const [date, setDate] = useState(milestone?.date ?? '');
  const [notes, setNotes] = useState(milestone?.notes ?? '');
  const [completed, setCompleted] = useState(milestone?.completed ?? false);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { name, date, notes: notes.trim() || null, completed };
      const saved = milestone ? await projectsApi.updateMilestone(projectId, milestone.id, body) : await projectsApi.createMilestone(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={milestone ? t('milestones.edit') : t('milestones.new')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('common.date')}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label={t('common.notes')}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
        <Checkbox label={t('milestones.completed')} checked={completed} onChange={setCompleted} />
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Contenuto di un template ricavato dal progetto: task senza date/risorse, milestone con offset dall'inizio. */
function templateFromProject(project: Project, tasks: Task[], milestones: Milestone[]) {
  const base = project.start_date ?? milestones.reduce<string | null>((min, m) => (min === null || m.date < min ? m.date : min), null);
  const templateTasks: TemplateTask[] = [...tasks].sort(byOrder).map((task) => ({
    name: task.name,
    description: task.description,
    planned_hours: task.planned_hours,
    location_type: task.location_type,
    time_slot_start: task.time_slot_start,
    time_slot_end: task.time_slot_end,
    flexible_date: task.flexible_date,
    saturday_work: task.saturday_work,
    sunday_work: task.sunday_work,
    holiday_work: task.holiday_work,
    annotation: task.annotation,
    notes: task.notes,
  }));
  const templateMilestones: TemplateMilestone[] = milestones.map((milestone) => ({
    name: milestone.name,
    offset_days: base ? Math.max(0, diffDays(base, milestone.date)) : 0,
    notes: milestone.notes,
  }));
  return { tasks: templateTasks, milestones: templateMilestones };
}

interface TaskRowProps {
  task: Task;
  projectId: number;
  editable: boolean;
  owner: string;
  links: LinkSummary;
  first: boolean;
  last: boolean;
  onMove: (direction: -1 | 1) => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

function TaskRow({ task, projectId, editable, owner, links, first, last, onMove, onEdit, onCopy, onDelete }: TaskRowProps) {
  const { t, lang } = useI18n();
  const canUpdate = useCan(SECTION.tasks, 'update') && editable;
  const canCreate = useCan(SECTION.tasks, 'create') && editable;
  const canDelete = useCan(SECTION.tasks, 'delete') && editable;
  const names = (tasks: Task[]) => tasks.map((item) => item.name).join(', ');
  return (
    <li className="task-row" data-testid={`task-row-${task.id}`}>
      <div className="task-row-main">
        <Link to={`/projects/${projectId}/tasks/${task.id}`} className="strong-link task-name">
          {task.name}
        </Link>
        <div className="task-meta">
          <TaskStatusBadge status={task.status} />
          <DeadlineBadge status={deadlineStatus(task, todayISO())} />
          <span className="text-muted text-small">
            {t('tasks.owner')}: {owner}
          </span>
          {(task.start_date || task.due_date) && (
            <span className="text-muted text-small">
              {task.start_date ? `${formatDate(task.start_date, lang)} → ` : ''}
              {task.due_date ? t('tasks.dueShort', { date: formatDate(task.due_date, lang) }) : ''}
            </span>
          )}
          <span className="text-muted text-small">
            {task.completion_pct}% · {t('tasks.remainingShort', { hours: formatHours(task.remaining_hours, lang) })}
          </span>
        </div>
        {(links.after.length > 0 || links.before.length > 0) && (
          <div className="task-meta text-muted text-small" data-testid={`task-links-${task.id}`}>
            <Icon name="link" size={12} />
            {links.after.length > 0 && <span>{t('tasks.linksAfter', { tasks: names(links.after) })}</span>}
            {links.before.length > 0 && <span>{t('tasks.linksBefore', { tasks: names(links.before) })}</span>}
          </div>
        )}
      </div>
      <div className="task-row-bars">
        <TaskBars task={task} compact />
      </div>
      <div className="row-actions">
        {canUpdate && (
          <>
            <button type="button" className="btn btn-sm" disabled={first} onClick={() => onMove(-1)} aria-label={t('common.moveUp', { name: task.name })}>
              <Icon name="chevron-up" />
            </button>
            <button type="button" className="btn btn-sm" disabled={last} onClick={() => onMove(1)} aria-label={t('common.moveDown', { name: task.name })}>
              <Icon name="chevron-down" />
            </button>
            <button type="button" className="btn btn-sm" onClick={onEdit} aria-label={`${t('common.edit')} ${task.name}`}>
              <Icon name="edit" />
            </button>
          </>
        )}
        {canCreate && (
          <button type="button" className="btn btn-sm" onClick={onCopy} aria-label={`${t('tasks.copy')} ${task.name}`} title={t('tasks.copy')}>
            <Icon name="copy" />
          </button>
        )}
        {canDelete && (
          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={onDelete} aria-label={`${t('common.delete')} ${task.name}`}>
            <Icon name="trash" />
          </button>
        )}
      </div>
    </li>
  );
}

interface ProjectData {
  project: Project;
  revisions: Revision[];
  milestones: Milestone[];
  tasks: Task[];
}

export function ProjectDetailPage() {
  const { t, lang } = useI18n();
  const routeParams = useParams();
  const projectId = Number(routeParams.projectId);
  const navigate = useNavigate();
  const permissions = useAuthStore((s) => s.permissions);
  const tabs = visibleProjectTabs(permissions);
  const tab = resolveProjectTab(routeParams.tab, permissions);
  const canReadRevisions = useCan(SECTION.revisions);
  const canReadMilestones = useCan(SECTION.milestones);
  const canReadTasks = useCan(SECTION.tasks);
  const state = useAsync<ProjectData>(async () => {
    const [project, revisions, milestones, tasks] = await Promise.all([
      projectsApi.get(projectId),
      canReadRevisions ? projectsApi.revisions(projectId) : Promise.resolve([]),
      canReadMilestones ? projectsApi.milestones(projectId) : Promise.resolve([]),
      canReadTasks ? projectsApi.tasks(projectId) : Promise.resolve([]),
    ]);
    return { project, revisions, milestones, tasks: tasks.sort(byOrder) };
  }, [projectId, canReadRevisions, canReadMilestones, canReadTasks]);
  // Un progetto chiuso nel frattempo (PROJECT_CLOSED): messaggio localizzato e ricarica in sola lettura
  const fail = (error: unknown) => {
    notifyError(error);
    if (isApiError(error, 'PROJECT_CLOSED')) void state.reload();
  };
  const clients = useLookup('clients') ?? [];
  const users = useLookup('users') ?? [];
  const me = useAuthStore((s) => s.user);
  const canUpdateProject = useCan(SECTION.projects, 'update');
  const canDeleteProject = useCan(SECTION.projects, 'delete');
  const canCreateProject = useCan(SECTION.projects, 'create');
  const canReadResources = useCan(SECTION.resources);
  const canReadTimeLogs = useCan(SECTION.timeLogs);
  const canReadSlots = useCan(SECTION.allocationSlots);
  const canCreateTemplate = useCan(SECTION.templates, 'create');
  const canCreateTask = useCan(SECTION.tasks, 'create');
  const canUpdateTask = useCan(SECTION.tasks, 'update');
  const canCreateRevision = useCan(SECTION.revisions, 'create');
  const canUpdateRevision = useCan(SECTION.revisions, 'update');
  const canDeleteRevision = useCan(SECTION.revisions, 'delete');
  const canCreateMilestone = useCan(SECTION.milestones, 'create');
  const canUpdateMilestone = useCan(SECTION.milestones, 'update');
  const canDeleteMilestone = useCan(SECTION.milestones, 'delete');
  const [editingProject, setEditingProject] = useState(false);
  const [copyingProject, setCopyingProject] = useState(false);
  const [taskDialog, setTaskDialog] = useState<{ task: Task | null; revisionId: number | null } | null>(null);
  const [revisionDialog, setRevisionDialog] = useState<Revision | 'new' | null>(null);
  const [milestoneDialog, setMilestoneDialog] = useState<Milestone | 'new' | null>(null);

  const data = state.data;
  const client = data?.project.client_id ? clients.find((c) => c.id === data.project.client_id) : undefined;
  useBreadcrumbs(
    client
      ? [{ label: t('nav.clients'), to: '/clients' }, { label: client.name, to: `/clients/${client.id}` }, { label: data?.project.name ?? '…' }]
      : [{ label: t('nav.projects'), to: '/projects' }, { label: data?.project.name ?? '…' }],
  );

  const patch = (update: Partial<ProjectData>) => state.setData((current) => (current ? { ...current, ...update } : current));
  // Le ore del progetto sono calcolate dal backend: si ricaricano dopo le modifiche ai task
  const refreshProject = async () => {
    try {
      patch({ project: await projectsApi.get(projectId) });
    } catch {
      // il dato resta quello precedente
    }
  };
  const upsertTask = (task: Task) => {
    const tasks = data?.tasks ?? [];
    patch({ tasks: (tasks.some((item) => item.id === task.id) ? tasks.map((item) => (item.id === task.id ? task : item)) : [...tasks, task]).sort(byOrder) });
    void refreshProject();
  };
  // Salvare un task con collegamenti può spostare le date di altri task: si ricarica l'elenco
  const refreshTasks = async () => {
    try {
      patch({ tasks: (await projectsApi.tasks(projectId)).sort(byOrder) });
    } catch {
      // il dato resta quello precedente
    }
  };

  const tasksById = useMemo(() => new Map((data?.tasks ?? []).map((item) => [item.id, item] as const)), [data?.tasks]);

  const groups = useMemo(() => {
    if (!data) return [];
    const result: { revision: Revision | null; tasks: Task[] }[] = data.revisions.map((revision) => ({
      revision,
      tasks: data.tasks.filter((task) => task.revision_id === revision.id),
    }));
    const loose = data.tasks.filter((task) => task.revision_id === null || !data.revisions.some((r) => r.id === task.revision_id));
    if (loose.length > 0 || result.length === 0) result.push({ revision: null, tasks: loose });
    return result;
  }, [data]);

  if (!data) return <AsyncContent state={state}>{() => null}</AsyncContent>;
  const { project } = data;
  const open = project.status === 'open';

  const setStatus = async (status: 'open' | 'closed') => {
    if (status === 'closed' && !(await confirmDialog({ title: t('projects.close'), message: t('projects.closeConfirm', { name: project.name }), confirmLabel: t('projects.close') })))
      return;
    try {
      patch({ project: await projectsApi.update(project.id, { status }) });
      toast.success(status === 'closed' ? t('projects.closed') : t('projects.reopened'));
    } catch (error) {
      fail(error);
    }
  };

  const removeProject = async () => {
    if (!(await confirmDialog({ title: t('projects.delete'), message: t('projects.deleteConfirm', { name: project.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await projectsApi.remove(project.id);
      toast.success(t('common.deleted'));
      navigate(project.client_id ? `/clients/${project.client_id}` : '/projects');
    } catch (error) {
      fail(error);
    }
  };

  const saveAsTemplate = async () => {
    const name = await promptDialog({ title: t('templates.saveFromProject'), message: t('templates.saveFromProjectHint'), inputLabel: t('common.name'), confirmLabel: t('common.save') });
    if (name === null) return;
    try {
      await templatesApi.create({ name: name || project.name, description: project.description, ...templateFromProject(project, data.tasks, data.milestones) });
      toast.success(t('templates.created'));
    } catch (error) {
      fail(error);
    }
  };

  const moveTask = async (group: Task[], task: Task, direction: -1 | 1) => {
    const index = group.findIndex((item) => item.id === task.id);
    const neighbour = group[index + direction];
    if (!neighbour) return;
    const ordered = [...data.tasks];
    const a = ordered.findIndex((item) => item.id === task.id);
    const b = ordered.findIndex((item) => item.id === neighbour.id);
    [ordered[a], ordered[b]] = [ordered[b], ordered[a]];
    try {
      const changed = ordered.map((item, position) => ({ item, position })).filter(({ item, position }) => item.sort_order !== position);
      const updated = await mapLimit(changed, 4, ({ item, position }) => tasksApi.order(item.id, position));
      const byId = new Map(updated.map((item) => [item.id, item]));
      patch({ tasks: ordered.map((item) => byId.get(item.id) ?? item).sort(byOrder) });
    } catch (error) {
      fail(error);
      void state.reload();
    }
  };

  const copyTask = async (task: Task) => {
    try {
      upsertTask(await tasksApi.copy(task.id, `${task.name} (${t('tasks.copySuffix')})`));
      toast.success(t('tasks.copied'));
    } catch (error) {
      fail(error);
    }
  };

  const deleteTask = async (task: Task) => {
    if (!(await confirmDialog({ title: t('tasks.delete'), message: t('tasks.deleteConfirm', { name: task.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await tasksApi.remove(task.id);
      patch({ tasks: data.tasks.filter((item) => item.id !== task.id) });
      void refreshProject();
      void refreshTasks();
      toast.success(t('common.deleted'));
    } catch (error) {
      fail(error);
    }
  };

  const recalculateDates = async () => {
    try {
      const result = await utilsApi.calculateDates({ project_id: project.id });
      const byId = new Map(data.tasks.map((item) => [item.id, item]));
      const outcome = recalcOutcome(result);
      if (outcome === 'skipped') toast.warning(t('tasks.recalcSkipped'));
      else if (outcome === 'unchanged') toast.info(t('tasks.recalcNone'));
      else toast.success(t('tasks.recalcDone', { count: result.changed.length }));
      if (result.conflicts.length > 0) toast.warning(t('tasks.recalcConflicts', { tasks: conflictNames(result.conflicts, byId).join(', ') }));
      await refreshTasks();
    } catch (error) {
      fail(error);
    }
  };

  const deleteRevision = async (revision: Revision) => {
    if (!(await confirmDialog({ title: t('revisions.delete'), message: t('revisions.deleteConfirm', { code: revision.code }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await projectsApi.removeRevision(project.id, revision.id);
      patch({
        revisions: data.revisions.filter((item) => item.id !== revision.id),
        tasks: data.tasks.map((task) => (task.revision_id === revision.id ? { ...task, revision_id: null } : task)),
      });
      toast.success(t('common.deleted'));
    } catch (error) {
      fail(error);
    }
  };

  const deleteMilestone = async (milestone: Milestone) => {
    if (!(await confirmDialog({ title: t('milestones.delete'), message: t('common.deleteConfirm', { name: milestone.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await projectsApi.removeMilestone(project.id, milestone.id);
      patch({ milestones: data.milestones.filter((item) => item.id !== milestone.id) });
      void refreshProject();
      toast.success(t('common.deleted'));
    } catch (error) {
      fail(error);
    }
  };

  return (
    <section>
      <PageHeader
        title={
          <>
            {project.code && <span className="text-muted">{project.code} · </span>}
            {project.name} <ProjectStatusBadge status={project.status} />
            {project.client_code && (
              <span className="badge badge-neutral" data-testid="project-client-code" title={t('projects.clientCode')}>
                {t('projects.clientCode')}: {project.client_code}
              </span>
            )}
          </>
        }
        subtitle={project.description ?? undefined}
        actions={
          <>
            {open && canUpdateProject && (
              <button type="button" className="btn" onClick={() => setEditingProject(true)}>
                <Icon name="edit" /> {t('common.edit')}
              </button>
            )}
            {canCreateProject && (
              <button type="button" className="btn" onClick={() => setCopyingProject(true)} data-testid="project-copy">
                <Icon name="copy" /> {t('projects.copy')}
              </button>
            )}
            {open && canCreateTemplate && canReadTasks && (
              <button type="button" className="btn" onClick={() => void saveAsTemplate()}>
                <Icon name="copy" /> {t('templates.saveFromProject')}
              </button>
            )}
            {open && canUpdateProject && (
              <button type="button" className="btn" onClick={() => void setStatus('closed')}>
                <Icon name="lock" /> {t('projects.close')}
              </button>
            )}
            {open && canDeleteProject && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => void removeProject()}>
                <Icon name="trash" /> {t('common.delete')}
              </button>
            )}
          </>
        }
      />
      {!open && (
        <ClosedBanner
          action={
            canUpdateProject && (
              <button type="button" className="btn btn-sm" onClick={() => void setStatus('open')}>
                {t('projects.reopen')}
              </button>
            )
          }
        />
      )}

      <div className="stat-grid">
        <div className="stat">
          <span className="stat-label">{t('projects.client')}</span>
          <span className="stat-value">{client ? <Link to={`/clients/${client.id}`}>{client.name}</Link> : project.client_id ? `#${project.client_id}` : t('projects.noClient')}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('projects.manager')}</span>
          <span className="stat-value">{userLabel(project.project_manager_id, users, me)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('projects.plannedHours')}</span>
          <span className="stat-value" data-testid="project-planned-hours">{formatHours(project.planned_hours, lang)} h</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('projects.loggedHours')}</span>
          <span className="stat-value">{formatHours(project.logged_hours, lang)} h</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t('projects.remainingHours')}</span>
          <span className="stat-value">{formatHours(project.remaining_hours, lang)} h</span>
        </div>
        <div className="stat">
          <span className="stat-label" title={t('projects.datesDerivedHint')}>
            {t('projects.period')}
          </span>
          <span className="stat-value" data-testid="project-period" title={t('projects.datesDerivedHint')}>
            {formatDate(project.start_date, lang)} → {formatDate(project.end_date, lang)}
          </span>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label={t('projectTabs.label')}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`project-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls="project-tab-panel"
            className={tab === item.id ? 'tab active' : 'tab'}
            data-testid={`project-tab-${item.id}`}
            onClick={() => navigate(item.id === 'overview' ? `/projects/${project.id}` : `/projects/${project.id}/${item.id}`, { replace: true })}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>
      <div id="project-tab-panel" role="tabpanel" aria-labelledby={`project-tab-${tab}`}>
        {tab === 'interventions' && <InterventionsTab project={project} open={open} onFail={fail} />}
        {tab === 'issues' && <IssuesTab project={project} open={open} onFail={fail} />}
        {tab === 'attachments' && <AttachmentsPanel project={project} open={open} onFail={fail} />}
        {tab === 'meetings' && <MeetingsTab project={project} open={open} onFail={fail} />}
        {tab === 'offers' && <OffersTab project={project} open={open} onFail={fail} />}
        {tab === 'updates' && <UpdatesTab project={project} open={open} onFail={fail} />}
        {tab === 'comments' && <CommentsTab project={project} open={open} onFail={fail} />}
        {tab === 'report' && <ReportPanel kind="projects" id={project.id} />}
      </div>

      {tab === 'overview' && (
        <>
      {project.general_info && (
        <div className="panel">
          <h2>{t('projects.generalInfo')}</h2>
          <Markdown source={project.general_info} />
        </div>
      )}

      {canReadTasks && (
        <div className="panel">
          <div className="panel-header">
            <h2>{t('tasks.title')}</h2>
            <div className="row-actions">
              {open && canUpdateTask && data.tasks.some(hasLinks) && (
                <button type="button" className="btn btn-sm" onClick={() => void recalculateDates()} title={t('tasks.recalcDatesHint')}>
                  <Icon name="refresh" /> {t('tasks.recalcDates')}
                </button>
              )}
              {open && canCreateTask && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setTaskDialog({ task: null, revisionId: null })}>
                  <Icon name="plus" /> {t('tasks.new')}
                </button>
              )}
            </div>
          </div>
          {data.tasks.length === 0 && <EmptyState>{t('tasks.empty')}</EmptyState>}
          {groups
            .filter((group) => group.tasks.length > 0 || group.revision !== null)
            .map((group) => (
              <div className="task-group" key={group.revision?.id ?? 'none'}>
                <h3 className="task-group-title">
                  {group.revision ? (
                    <>
                      <span className="badge badge-neutral">{group.revision.code}</span> {group.revision.title}
                    </>
                  ) : (
                    t('tasks.noRevision')
                  )}
                  <span className="text-muted text-small"> · {t('tasks.count', { count: group.tasks.length })}</span>
                  {group.revision && open && canCreateTask && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setTaskDialog({ task: null, revisionId: group.revision!.id })}>
                      <Icon name="plus" /> {t('tasks.newInRevision')}
                    </button>
                  )}
                </h3>
                {group.tasks.length === 0 ? (
                  <p className="text-muted text-small">{t('tasks.emptyRevision')}</p>
                ) : (
                  <ul className="task-list">
                    {group.tasks.map((task, index) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        projectId={project.id}
                        editable={open}
                        owner={userLabel(task.task_owner_id, users, me)}
                        links={linkSummary(task, tasksById)}
                        first={index === 0}
                        last={index === group.tasks.length - 1}
                        onMove={(direction) => void moveTask(group.tasks, task, direction)}
                        onEdit={() => setTaskDialog({ task, revisionId: task.revision_id })}
                        onCopy={() => void copyTask(task)}
                        onDelete={() => void deleteTask(task)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            ))}
        </div>
      )}

      {canReadResources && (canReadTimeLogs || canReadSlots) && <ProjectResourcesPanel project={project} />}

      <div className="detail-grid">
        {canReadRevisions && (
          <div className="panel">
            <div className="panel-header">
              <h2>{t('revisions.title')}</h2>
              {open && canCreateRevision && (
                <button type="button" className="btn btn-sm" onClick={() => setRevisionDialog('new')}>
                  <Icon name="plus" /> {t('revisions.new')}
                </button>
              )}
            </div>
            {data.revisions.length === 0 ? (
              <EmptyState>{t('revisions.empty')}</EmptyState>
            ) : (
              <ul className="simple-list">
                {data.revisions.map((revision) => (
                  <li key={revision.id}>
                    <div>
                      <strong>{revision.code}</strong> {revision.title}
                      {revision.notes && <p className="text-muted text-small">{revision.notes}</p>}
                    </div>
                    <div className="row-actions">
                      {open && canUpdateRevision && (
                        <button type="button" className="btn btn-sm" onClick={() => setRevisionDialog(revision)} aria-label={`${t('common.edit')} ${revision.code}`}>
                          <Icon name="edit" />
                        </button>
                      )}
                      {open && canDeleteRevision && (
                        <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void deleteRevision(revision)} aria-label={`${t('common.delete')} ${revision.code}`}>
                          <Icon name="trash" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {canReadMilestones && (
          <div className="panel">
            <div className="panel-header">
              <h2>{t('milestones.title')}</h2>
              {open && canCreateMilestone && (
                <button type="button" className="btn btn-sm" onClick={() => setMilestoneDialog('new')}>
                  <Icon name="plus" /> {t('milestones.new')}
                </button>
              )}
            </div>
            {data.milestones.length === 0 ? (
              <EmptyState>{t('milestones.empty')}</EmptyState>
            ) : (
              <ul className="simple-list">
                {data.milestones.map((milestone) => (
                  <li key={milestone.id}>
                    <div>
                      {milestone.completed && <Icon name="check" className="text-success" />} <strong>{milestone.name}</strong>
                      <p className="text-muted text-small">
                        {formatDate(milestone.date, lang)}
                        {milestone.completed ? ` · ${t('milestones.completed')}` : ''}
                      </p>
                    </div>
                    <div className="row-actions">
                      {open && canUpdateMilestone && (
                        <button type="button" className="btn btn-sm" onClick={() => setMilestoneDialog(milestone)} aria-label={`${t('common.edit')} ${milestone.name}`}>
                          <Icon name="edit" />
                        </button>
                      )}
                      {open && canDeleteMilestone && (
                        <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void deleteMilestone(milestone)} aria-label={`${t('common.delete')} ${milestone.name}`}>
                          <Icon name="trash" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {editingProject && (
        <ProjectDialog
          project={project}
          onClose={() => setEditingProject(false)}
          onSaved={(saved) => {
            patch({ project: saved });
            setEditingProject(false);
          }}
        />
      )}
      {copyingProject && (
        <CopyProjectDialog
          project={project}
          onClose={() => setCopyingProject(false)}
          onCopied={(copy) => {
            setCopyingProject(false);
            navigate(`/projects/${copy.id}`);
          }}
        />
      )}
      {taskDialog && (
        <TaskDialog
          project={project}
          task={taskDialog.task}
          revisions={data.revisions}
          milestones={data.milestones}
          tasks={data.tasks}
          defaultRevisionId={taskDialog.revisionId}
          onClose={() => setTaskDialog(null)}
          onSaved={(task) => {
            upsertTask(task);
            void refreshTasks();
            setTaskDialog(null);
          }}
        />
      )}
      {revisionDialog && (
        <RevisionDialog
          projectId={project.id}
          revision={revisionDialog === 'new' ? null : revisionDialog}
          onClose={() => setRevisionDialog(null)}
          onSaved={(revision) => {
            patch({
              revisions: data.revisions.some((item) => item.id === revision.id)
                ? data.revisions.map((item) => (item.id === revision.id ? revision : item))
                : [...data.revisions, revision],
            });
            setRevisionDialog(null);
          }}
        />
      )}
      {milestoneDialog && (
        <MilestoneDialog
          projectId={project.id}
          milestone={milestoneDialog === 'new' ? null : milestoneDialog}
          onClose={() => setMilestoneDialog(null)}
          onSaved={(milestone) => {
            const list = data.milestones.some((item) => item.id === milestone.id)
              ? data.milestones.map((item) => (item.id === milestone.id ? milestone : item))
              : [...data.milestones, milestone];
            patch({ milestones: list.sort((a, b) => a.date.localeCompare(b.date)) });
            void refreshProject();
            setMilestoneDialog(null);
          }}
        />
      )}
    </section>
  );
}
