import { Fragment, useEffect, useMemo, useState, type DragEvent, type FormEvent, type HTMLAttributes } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { foldersApi, projectsApi, tasksApi, templatesApi, utilsApi, type TaskMoveBody } from '../../api/endpoints';
import { onApiMutation } from '../../api/http';
import type { Milestone, Project, ProjectStatus, Revision, Task, TaskFolder, TemplateMilestone, TemplateTask } from '../../api/types';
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
import { resolveProjectTab, tabCount, visibleProjectTabs, type TabWithCount } from '../../lib/projectTabs';
import { deadlineStatus } from '../../lib/progress';
import { pasteRequest } from '../../lib/taskClipboard';
import { buildRevisionTree, type FolderNode } from '../../lib/taskFolders';
import { arrowAnchor, dropPosition, planFolderDrop, planTaskDrop, type DragItem, type DropTarget } from '../../lib/treeDnd';
import { conflictNames, hasLinks, linkSummary, recalcOutcome, type LinkSummary } from '../../lib/taskLinks';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { useTaskClipboard } from '../../stores/taskClipboard';
import { toast } from '../../stores/toast';
import { CopyProjectDialog } from './CopyProjectDialog';
import { FolderDialog } from './FolderDialog';
import { MoveDialog } from './MoveDialog';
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

/** Bersaglio evidenziato durante un trascinamento. */
interface DropHint {
  target: DropTarget;
}
const sameHint = (a: DropHint | null, b: DropHint) => a !== null && JSON.stringify(a.target) === JSON.stringify(b.target);

function RevisionDialog({ projectId, revision, onClose, onSaved }: { projectId: number; revision: Revision | null; onClose: () => void; onSaved: (r: Revision) => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState(revision?.code ?? '');
  const [title, setTitle] = useState(revision?.title ?? '');
  const [notes, setNotes] = useState(revision?.notes ?? '');
  const [status, setStatus] = useState<ProjectStatus>(revision?.status ?? 'open');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { code, title: title.trim() || null, notes: notes.trim() || null, status };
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
        <Field label={t('revisions.status')} hint={t('revisions.statusHint')}>
          <select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)} name="revision-status">
            <option value="open">{t('revisionStatus.open')}</option>
            <option value="closed">{t('revisionStatus.closed')}</option>
          </select>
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

/** Trascinamento di una riga (feedback 50): proprietà HTML5 del `li`, classe di stato e pulsante «Sposta in…». */
interface RowDnd {
  liProps: HTMLAttributes<HTMLLIElement>;
  stateClass: string;
  onMoveTo: () => void;
}

interface TaskRowProps {
  task: Task;
  projectId: number;
  editable: boolean;
  owner: string;
  links: LinkSummary;
  first: boolean;
  last: boolean;
  /** Livello di annidamento nelle cartelle (0 = radice della revisione). */
  depth?: number;
  dnd?: RowDnd;
  onMove: (direction: -1 | 1) => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

function TaskRow({ task, projectId, editable, owner, links, first, last, depth = 0, dnd, onMove, onEdit, onCopy, onDelete }: TaskRowProps) {
  const { t, lang } = useI18n();
  const canUpdate = useCan(SECTION.tasks, 'update') && editable;
  const canCreate = useCan(SECTION.tasks, 'create') && editable;
  const canDelete = useCan(SECTION.tasks, 'delete') && editable;
  const names = (tasks: Task[]) => tasks.map((item) => item.name).join(', ');
  return (
    <li
      {...dnd?.liProps}
      className={['task-row', depth > 0 ? 'in-folder' : '', dnd?.stateClass ?? ''].filter(Boolean).join(' ')}
      data-testid={`task-row-${task.id}`}
      style={depth > 0 ? { marginLeft: `${depth * 1.25}rem` } : undefined}
    >
      <div className="task-row-main">
        {dnd && <Icon name="grip" size={14} className="drag-grip" />}
        <Link to={`/projects/${projectId}/tasks/${task.id}`} className="strong-link task-name" draggable={false}>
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
            {dnd && (
              <button type="button" className="btn btn-sm" onClick={dnd.onMoveTo} aria-label={`${t('tree.move')} ${task.name}`} title={t('tree.move')} data-testid={`task-move-${task.id}`}>
                <Icon name="arrow-right" />
              </button>
            )}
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

interface FolderRowProps {
  node: FolderNode;
  editable: boolean;
  collapsed: boolean;
  first: boolean;
  last: boolean;
  pasteLabel: string | null;
  dnd?: RowDnd;
  onToggle: () => void;
  onMove: (direction: -1 | 1) => void;
  onAddTask: () => void;
  onAddFolder: () => void;
  onPaste: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** Riga di una cartella: nome, conteggio task e barre con il monte ore totale dei task contenuti (anche sottocartelle). */
function FolderRow({ node, editable, collapsed, first, last, pasteLabel, dnd, onToggle, onMove, onAddTask, onAddFolder, onPaste, onEdit, onDelete }: FolderRowProps) {
  const { t } = useI18n();
  const canUpdate = useCan(SECTION.tasks, 'update') && editable;
  const canCreate = useCan(SECTION.tasks, 'create') && editable;
  const canDelete = useCan(SECTION.tasks, 'delete') && editable;
  const { folder } = node;
  return (
    <li
      {...dnd?.liProps}
      className={['folder-row', dnd?.stateClass ?? ''].filter(Boolean).join(' ')}
      data-testid={`folder-row-${folder.id}`}
      style={node.depth > 0 ? { marginLeft: `${node.depth * 1.25}rem` } : undefined}
    >
      <div className="folder-row-main">
        {dnd && <Icon name="grip" size={14} className="drag-grip" />}
        <button
          type="button"
          className="folder-toggle"
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? 'folders.expand' : 'folders.collapse', { name: folder.name })}
          onClick={onToggle}
        >
          <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} />
        </button>
        <Icon name="folder" size={16} />
        <span className="folder-name">{folder.name}</span>
        <span className="text-muted text-small" title={t('folders.totalsHint')}>
          {t('folders.tasksCount', { count: folder.task_count })}
        </span>
      </div>
      <div className="task-row-bars" data-testid={`folder-totals-${folder.id}`} title={t('folders.totalsHint')}>
        <TaskBars task={folder} compact />
      </div>
      <div className="row-actions">
        {canUpdate && (
          <>
            <button type="button" className="btn btn-sm" disabled={first} onClick={() => onMove(-1)} aria-label={t('common.moveUp', { name: folder.name })}>
              <Icon name="chevron-up" />
            </button>
            <button type="button" className="btn btn-sm" disabled={last} onClick={() => onMove(1)} aria-label={t('common.moveDown', { name: folder.name })}>
              <Icon name="chevron-down" />
            </button>
          </>
        )}
        {canCreate && (
          <>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onAddTask} aria-label={`${t('tasks.newInFolder')} – ${folder.name}`} title={t('tasks.new')}>
              <Icon name="plus" /> {t('tasks.newInFolder')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onAddFolder} aria-label={`${t('folders.newIn')} – ${folder.name}`} title={t('folders.new')}>
              <Icon name="folder" /> {t('folders.newIn')}
            </button>
            {pasteLabel && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={onPaste} aria-label={`${t('tasks.paste')} – ${folder.name}`} title={pasteLabel} data-testid={`paste-folder-${folder.id}`}>
                <Icon name="clipboard-check" /> {t('tasks.paste')}
              </button>
            )}
          </>
        )}
        {canUpdate && (
          <>
            <button type="button" className="btn btn-sm" onClick={onEdit} aria-label={`${t('common.edit')} ${folder.name}`}>
              <Icon name="edit" />
            </button>
            {dnd && (
              <button type="button" className="btn btn-sm" onClick={dnd.onMoveTo} aria-label={`${t('tree.move')} ${folder.name}`} title={t('tree.move')} data-testid={`folder-move-${folder.id}`}>
                <Icon name="arrow-right" />
              </button>
            )}
          </>
        )}
        {canDelete && (
          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={onDelete} aria-label={`${t('common.delete')} ${folder.name}`}>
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
  folders: TaskFolder[];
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
    const [project, revisions, folders, milestones, tasks] = await Promise.all([
      projectsApi.get(projectId),
      canReadRevisions ? projectsApi.revisions(projectId) : Promise.resolve([]),
      canReadTasks ? projectsApi.folders(projectId) : Promise.resolve([]),
      canReadMilestones ? projectsApi.milestones(projectId) : Promise.resolve([]),
      canReadTasks ? projectsApi.tasks(projectId) : Promise.resolve([]),
    ]);
    return { project, revisions, folders, milestones, tasks: tasks.sort(byOrder) };
  }, [projectId, canReadRevisions, canReadMilestones, canReadTasks]);
  // Contatori dei badge delle tab: si riallineano dopo ogni scrittura che può cambiarli
  const counts = useAsync(() => projectsApi.counts(projectId), [projectId]);
  const reloadCounts = counts.reload;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onApiMutation((_method, url) => {
      if (!/^\/(projects|tasks|folders|issues|offers|meetings|comments|attachments)\b/.test(url)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void reloadCounts(), 300);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [reloadCounts]);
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
  const [taskDialog, setTaskDialog] = useState<{ task: Task | null; revisionId: number | null; folderId: number | null } | null>(null);
  const [revisionDialog, setRevisionDialog] = useState<Revision | 'new' | null>(null);
  const [milestoneDialog, setMilestoneDialog] = useState<Milestone | 'new' | null>(null);
  const [folderDialog, setFolderDialog] = useState<{ folder: TaskFolder | null; revisionId: number | null; parentId: number | null } | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const clip = useTaskClipboard((s) => s.clip);
  const clearClipboard = useTaskClipboard((s) => s.clear);
  const [drag, setDrag] = useState<DragItem | null>(null);
  const [hint, setHint] = useState<DropHint | null>(null);
  const [moveDialog, setMoveDialog] = useState<{ kind: 'task'; task: Task } | { kind: 'folder'; folder: TaskFolder } | null>(null);
  const data = state.data;
  const client = data?.project.client_id ? clients.find((c) => c.id === data.project.client_id) : undefined;
  useBreadcrumbs(
    client
      ? [{ label: t('nav.clients'), to: '/clients' }, { label: client.name, to: `/clients/${client.id}` }, { label: data?.project.name ?? '…' }]
      : [{ label: t('nav.projects'), to: '/projects' }, { label: data?.project.name ?? '…' }],
  );

  const patch = (update: Partial<ProjectData>) => state.setData((current) => (current ? { ...current, ...update } : current));
  // Le ore del progetto (e i totali delle cartelle) sono calcolate dal backend: si ricaricano dopo le modifiche ai task
  const refreshProject = async () => {
    try {
      const [project, folders] = await Promise.all([projectsApi.get(projectId), canReadTasks ? projectsApi.folders(projectId) : Promise.resolve(undefined)]);
      patch(folders ? { project, folders } : { project });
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
    const known = new Set(data.revisions.map((revision) => revision.id));
    const make = (revision: Revision | null, tasks: Task[]) => ({ revision, tasks, tree: buildRevisionTree(data.folders, tasks, revision?.id ?? null) });
    const result = data.revisions.map((revision) => make(revision, data.tasks.filter((task) => task.revision_id === revision.id)));
    const loose = data.tasks.filter((task) => task.revision_id === null || !known.has(task.revision_id));
    const looseFolders = data.folders.some((folder) => folder.revision_id === null || !known.has(folder.revision_id));
    if (loose.length > 0 || looseFolders || result.length === 0) result.push(make(null, loose));
    return result;
  }, [data]);

  if (!data) return <AsyncContent state={state}>{() => null}</AsyncContent>;
  const { project } = data;
  const open = project.status === 'open';
  // Con revisioni lo stato del progetto deriva da esse (si apre/chiude dalle revisioni)
  const hasRevisions = data.revisions.length > 0;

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

  const moveTask = async (siblings: Task[], task: Task, direction: -1 | 1) => {
    const anchor = arrowAnchor(siblings.map((item) => item.id), siblings.findIndex((item) => item.id === task.id), direction);
    if (anchor === undefined) return;
    await runTaskMove(task.id, { before_task_id: anchor });
  };

  // Riordino/spostamento di un task (frecce, trascinamento, «Sposta in…»): il backend rinumera i fratelli
  const runTaskMove = async (taskId: number, body: TaskMoveBody) => {
    try {
      await tasksApi.move(taskId, body);
      await Promise.all([refreshTasks(), refreshProject()]);
    } catch (error) {
      fail(error);
      void state.reload();
    }
  };

  const runFolderMove = async (folderId: number, body: Record<string, unknown>) => {
    try {
      await foldersApi.update(folderId, body);
      await state.reload();
    } catch (error) {
      fail(error);
      void state.reload();
    }
  };

  const canReorder = open && canUpdateTask;

  // Trascinamento HTML5 nativo (feedback 50): righe di task e cartelle; si rilascia su un task (prima/dopo), su una
  // cartella (dentro) o sull'intestazione di una revisione (radice). Le regole le calcola lib/treeDnd.ts
  const planDrop = (item: DragItem, target: DropTarget) =>
    item.kind === 'task' ? planTaskDrop(item.id, target, data.tasks, data.folders) : planFolderDrop(item.id, target, data.folders);

  const hintOf = (target: DropTarget): DropHint => ({ target });

  const dropHandlers = (target: (event: DragEvent<HTMLElement>) => DropTarget) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!drag) return;
      const resolved = target(event);
      if (!planDrop(drag, resolved)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (!sameHint(hint, hintOf(resolved))) setHint(hintOf(resolved));
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!drag) return;
      const resolved = target(event);
      const plan = planDrop(drag, resolved);
      if (!plan) return;
      event.preventDefault();
      const item = drag;
      setDrag(null);
      setHint(null);
      if (item.kind === 'task') void runTaskMove(item.id, plan as TaskMoveBody);
      else void runFolderMove(item.id, plan as unknown as Record<string, unknown>);
    },
  });

  const rowPosition = (event: DragEvent<HTMLElement>) => dropPosition(event.clientY, event.currentTarget.getBoundingClientRect());

  const dragHandlers = (item: DragItem) => ({
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', `${item.kind}:${item.id}`);
      setDrag(item);
    },
    onDragEnd: () => {
      setDrag(null);
      setHint(null);
    },
  });

  const taskDnd = (task: Task): RowDnd | undefined =>
    canReorder
      ? {
          liProps: {
            ...dragHandlers({ kind: 'task', id: task.id }),
            ...dropHandlers((event) => ({ kind: 'task', id: task.id, position: rowPosition(event) })),
          },
          stateClass: [drag?.kind === 'task' && drag.id === task.id ? 'dragging' : '', hint?.target.kind === 'task' && hint.target.id === task.id ? `drop-${hint.target.position}` : ''].filter(Boolean).join(' '),
          onMoveTo: () => setMoveDialog({ kind: 'task', task }),
        }
      : undefined;

  const folderDnd = (folder: TaskFolder): RowDnd | undefined =>
    canReorder
      ? {
          liProps: {
            ...dragHandlers({ kind: 'folder', id: folder.id }),
            ...dropHandlers(() => ({ kind: 'folder', id: folder.id })),
          },
          stateClass: [drag?.kind === 'folder' && drag.id === folder.id ? 'dragging' : '', hint?.target.kind === 'folder' && hint.target.id === folder.id ? 'drop-into' : ''].filter(Boolean).join(' '),
          onMoveTo: () => setMoveDialog({ kind: 'folder', folder }),
        }
      : undefined;

  const revisionDropProps = (revisionId: number | null) =>
    canReorder
      ? {
          ...dropHandlers(() => ({ kind: 'revision', id: revisionId })),
          className: hint?.target.kind === 'revision' && hint.target.id === revisionId ? 'task-group-title drop-into' : 'task-group-title',
        }
      : { className: 'task-group-title' };

  // «Copia task» mette il task in memoria: «Incolla task» lo duplica dove ci si trova (anche in un altro progetto)
  const copyTask = (task: Task) => {
    useTaskClipboard.getState().copy(task, project.name);
    toast.success(t('tasks.copiedToClipboard', { name: task.name }));
  };

  const pasteTask = async (revisionId: number | null, folderId: number | null) => {
    if (!clip) return;
    const { id, body } = pasteRequest(clip, { projectId: project.id, revisionId, folderId }, t('tasks.copySuffix'));
    try {
      upsertTask(await tasksApi.copy(id, body));
      void refreshTasks();
      toast.success(t('tasks.pasted'));
    } catch (error) {
      if (isApiError(error) && error.status === 404 && error.message.toLowerCase().includes('task')) {
        clearClipboard();
        toast.error(t('tasks.pasteGone'));
      } else {
        fail(error);
      }
    }
  };

  const moveFolder = async (siblings: FolderNode[], node: FolderNode, direction: -1 | 1) => {
    const ordered = siblings.map((item) => item.folder);
    const index = ordered.findIndex((folder) => folder.id === node.folder.id);
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    try {
      const changed = ordered.map((folder, position) => ({ folder, position })).filter(({ folder, position }) => folder.sort_order !== position);
      const updated = await mapLimit(changed, 4, ({ folder, position }) => foldersApi.update(folder.id, { sort_order: position }));
      const byId = new Map(updated.map((folder) => [folder.id, folder]));
      patch({ folders: data.folders.map((folder) => byId.get(folder.id) ?? folder) });
    } catch (error) {
      fail(error);
      void state.reload();
    }
  };

  const deleteFolder = async (folder: TaskFolder) => {
    if (!(await confirmDialog({ title: t('folders.delete'), message: t('folders.deleteConfirm', { name: folder.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await foldersApi.remove(folder.id);
      toast.success(t('common.deleted'));
      await state.reload();
    } catch (error) {
      fail(error);
    }
  };

  const toggleFolder = (id: number) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const changeRevisionStatus = async (revision: Revision, status: ProjectStatus) => {
    if (status === 'closed') {
      const last = data.revisions.filter((item) => item.status === 'open').length === 1;
      const message = last ? t('revisions.closeLastConfirm', { code: revision.code, name: project.name }) : t('revisions.closeConfirm', { code: revision.code });
      if (!(await confirmDialog({ title: t('revisions.close'), message, confirmLabel: t('revisions.close') }))) return;
    }
    try {
      const saved = await projectsApi.updateRevision(project.id, revision.id, { status });
      patch({ revisions: data.revisions.map((item) => (item.id === saved.id ? saved : item)) });
      await refreshProject();
      toast.success(status === 'closed' ? t('revisions.closedDone') : t('revisions.reopenedDone'));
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
    if (!(await confirmDialog({ title: t('tasks.recalcDates'), message: t('tasks.recalcConfirm'), confirmLabel: t('tasks.recalcDates') }))) return;
    try {
      const result = await utilsApi.calculateDates({ project_id: project.id, reset: true });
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
        folders: data.folders.map((folder) => (folder.revision_id === revision.id ? { ...folder, revision_id: null } : folder)),
        tasks: data.tasks.map((task) => (task.revision_id === revision.id ? { ...task, revision_id: null } : task)),
      });
      void refreshProject();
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

  const pasteLabel = clip ? t('tasks.pasteHint', { name: clip.name, project: clip.project_name }) : null;

  // Task di un livello (radice della revisione o dentro una cartella), con la loro indentazione
  const renderTasks = (tasks: Task[], depth: number) =>
    tasks.map((task, index) => (
      <TaskRow
        key={task.id}
        task={task}
        projectId={project.id}
        editable={open}
        owner={userLabel(task.task_owner_id, users, me)}
        links={linkSummary(task, tasksById)}
        first={index === 0}
        last={index === tasks.length - 1}
        depth={depth}
        dnd={taskDnd(task)}
        onMove={(direction) => void moveTask(tasks, task, direction)}
        onEdit={() => setTaskDialog({ task, revisionId: task.revision_id, folderId: task.folder_id })}
        onCopy={() => copyTask(task)}
        onDelete={() => void deleteTask(task)}
      />
    ));

  // Cartelle di un livello: riga con i totali, poi (se aperta) sottocartelle e task contenuti
  const renderFolders = (nodes: FolderNode[], revisionId: number | null) =>
    nodes.map((node, index) => {
      const isCollapsed = collapsed.has(node.folder.id);
      return (
        <Fragment key={`folder-${node.folder.id}`}>
          <FolderRow
            node={node}
            editable={open}
            collapsed={isCollapsed}
            first={index === 0}
            last={index === nodes.length - 1}
            pasteLabel={pasteLabel}
            dnd={folderDnd(node.folder)}
            onToggle={() => toggleFolder(node.folder.id)}
            onMove={(direction) => void moveFolder(nodes, node, direction)}
            onAddTask={() => setTaskDialog({ task: null, revisionId, folderId: node.folder.id })}
            onAddFolder={() => setFolderDialog({ folder: null, revisionId, parentId: node.folder.id })}
            onPaste={() => void pasteTask(revisionId, node.folder.id)}
            onEdit={() => setFolderDialog({ folder: node.folder, revisionId, parentId: node.folder.parent_id })}
            onDelete={() => void deleteFolder(node.folder)}
          />
          {!isCollapsed && (
            <>
              {renderFolders(node.folders, revisionId)}
              {renderTasks(node.tasks, node.depth + 1)}
              {node.folders.length === 0 && node.tasks.length === 0 && (
                <li className="text-muted text-small" style={{ marginLeft: `${(node.depth + 1) * 1.25}rem`, padding: '0.4rem 0' }}>
                  {t('folders.empty')}
                </li>
              )}
            </>
          )}
        </Fragment>
      );
    });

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
            {open && canUpdateProject && !hasRevisions && (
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
          message={hasRevisions ? t('project.closedByRevisions') : undefined}
          action={
            canUpdateProject &&
            !hasRevisions && (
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
        {tabs.map((item) => {
          const count = tabCount(item.id, counts.data);
          return (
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
              {count !== null && (
                <span
                  className={count === 0 ? 'tab-count tab-count-neutral is-zero' : 'tab-count tab-count-neutral'}
                  data-testid={`project-tab-count-${item.id}`}
                  title={t(`projectTabs.count.${item.id as TabWithCount}`, { count })}
                  aria-label={t(`projectTabs.count.${item.id as TabWithCount}`, { count })}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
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
              {clip && (
                <span className="text-muted text-small task-clipboard-note" data-testid="task-clipboard">
                  <Icon name="clipboard-check" size={14} /> {clip.name}
                  <button type="button" className="btn btn-sm btn-ghost" onClick={clearClipboard} aria-label={t('tasks.clipboardClear')} title={t('tasks.clipboardClear')}>
                    <Icon name="x" size={14} />
                  </button>
                </span>
              )}
              {open && canUpdateTask && data.tasks.some(hasLinks) && (
                <button type="button" className="btn btn-sm" onClick={() => void recalculateDates()} title={t('tasks.recalcDatesHint')}>
                  <Icon name="refresh" /> {t('tasks.recalcDates')}
                </button>
              )}
              {open && canCreateTask && (
                <button type="button" className="btn btn-sm" onClick={() => setFolderDialog({ folder: null, revisionId: null, parentId: null })} data-testid="folder-new">
                  <Icon name="folder" /> {t('folders.new')}
                </button>
              )}
              {open && canCreateTask && pasteLabel && (
                <button type="button" className="btn btn-sm" onClick={() => void pasteTask(null, null)} title={pasteLabel} data-testid="task-paste">
                  <Icon name="clipboard-check" /> {t('tasks.paste')}
                </button>
              )}
              {open && canCreateTask && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setTaskDialog({ task: null, revisionId: null, folderId: null })}>
                  <Icon name="plus" /> {t('tasks.new')}
                </button>
              )}
            </div>
          </div>
          {canReorder && (data.tasks.length > 0 || data.folders.length > 0) && (
            <p className="text-muted text-small" data-testid="tree-drag-hint">
              {t('tree.dragHint')}
            </p>
          )}
          {data.tasks.length === 0 && data.folders.length === 0 && <EmptyState>{t('tasks.empty')}</EmptyState>}
          {groups
            .filter((group) => group.tasks.length > 0 || group.tree.folders.length > 0 || group.revision !== null)
            .map((group) => (
              <div className="task-group" key={group.revision?.id ?? 'none'}>
                <h3 {...revisionDropProps(group.revision?.id ?? null)} data-testid={`revision-drop-${group.revision?.id ?? 'none'}`}>
                  {group.revision ? (
                    <>
                      <span className="badge badge-neutral">{group.revision.code}</span> {group.revision.title}
                      {group.revision.status === 'closed' && (
                        <span className="badge badge-project-closed">
                          <Icon name="lock" size={12} /> {t('revisionStatus.closed')}
                        </span>
                      )}
                    </>
                  ) : (
                    t('tasks.noRevision')
                  )}
                  <span className="text-muted text-small"> · {t('tasks.count', { count: group.tasks.length })}</span>
                  {group.revision && open && canCreateTask && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setTaskDialog({ task: null, revisionId: group.revision!.id, folderId: null })}>
                      <Icon name="plus" /> {t('tasks.newInRevision')}
                    </button>
                  )}
                  {group.revision && open && canCreateTask && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setFolderDialog({ folder: null, revisionId: group.revision!.id, parentId: null })}>
                      <Icon name="folder" /> {t('folders.new')}
                    </button>
                  )}
                  {group.revision && open && canCreateTask && pasteLabel && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => void pasteTask(group.revision!.id, null)} title={pasteLabel} data-testid={`paste-revision-${group.revision.id}`}>
                      <Icon name="clipboard-check" /> {t('tasks.paste')}
                    </button>
                  )}
                </h3>
                {group.tasks.length === 0 && group.tree.folders.length === 0 ? (
                  <p className="text-muted text-small">{t('tasks.emptyRevision')}</p>
                ) : (
                  <ul className="task-list">
                    {renderFolders(group.tree.folders, group.revision?.id ?? null)}
                    {renderTasks(group.tree.tasks, 0)}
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
                  <li key={revision.id} data-testid={`revision-${revision.id}`}>
                    <div>
                      <strong>{revision.code}</strong> {revision.title}{' '}
                      <span className={revision.status === 'open' ? 'badge badge-project-open' : 'badge badge-project-closed'} data-testid={`revision-status-${revision.id}`}>
                        {revision.status === 'closed' && <Icon name="lock" size={12} />} {t(`revisionStatus.${revision.status}`)}
                      </span>
                      {revision.notes && <p className="text-muted text-small">{revision.notes}</p>}
                    </div>
                    <div className="row-actions">
                      {canUpdateRevision && (revision.status === 'closed' || open) && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void changeRevisionStatus(revision, revision.status === 'open' ? 'closed' : 'open')}
                          data-testid={`revision-toggle-${revision.id}`}
                        >
                          <Icon name={revision.status === 'open' ? 'lock' : 'refresh'} /> {revision.status === 'open' ? t('revisions.close') : t('revisions.reopen')}
                        </button>
                      )}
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
          statusFromRevisions={hasRevisions}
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
          folders={data.folders}
          milestones={data.milestones}
          tasks={data.tasks}
          defaultRevisionId={taskDialog.revisionId}
          defaultFolderId={taskDialog.folderId}
          onClose={() => setTaskDialog(null)}
          onSaved={(task) => {
            upsertTask(task);
            void refreshTasks();
            setTaskDialog(null);
          }}
        />
      )}
      {folderDialog && (
        <FolderDialog
          projectId={project.id}
          folder={folderDialog.folder}
          folders={data.folders}
          revisions={data.revisions}
          defaultRevisionId={folderDialog.revisionId}
          defaultParentId={folderDialog.parentId}
          onClose={() => setFolderDialog(null)}
          onSaved={() => {
            setFolderDialog(null);
            void state.reload();
          }}
        />
      )}
      {moveDialog && (
        <MoveDialog
          item={moveDialog}
          folders={data.folders}
          revisions={data.revisions}
          onClose={() => setMoveDialog(null)}
          onMoved={() => {
            setMoveDialog(null);
            void state.reload();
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
            void refreshProject();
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
