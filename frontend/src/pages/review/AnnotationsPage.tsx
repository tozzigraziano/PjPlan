import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { tasksApi } from '../../api/endpoints';
import type { Task } from '../../api/types';
import { EmptyState, ErrorState, Field, Loading, PageHeader, TaskStatusBadge } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { annotationTasks, hasAnnotation, type AnnotationMode } from '../../lib/review';
import { useCan } from '../../stores/auth';
import { useBoardData, useBoardStore } from '../../stores/board';
import { toast } from '../../stores/toast';

const MODES: AnnotationMode[] = ['with', 'without', 'all'];
const MAX_LENGTH = 10_000;

function AnnotationEditor({ task, onDone }: { task: Task; onDone: () => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState(task.annotation ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = await tasksApi.update(task.id, { annotation: value.trim() === '' ? null : value.trim() });
      useBoardStore.getState().patchTask(saved);
      toast.success(t('annotations.saved'));
      onDone();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="annotation-editor" onSubmit={(event) => void submit(event)}>
      <Field label={t('annotations.field')} hint={t('annotations.hint')}>
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={3} maxLength={MAX_LENGTH} data-testid={`annotation-input-${task.id}`} />
      </Field>
      <div className="form-actions">
        <button type="button" className="btn btn-sm" onClick={onDone} disabled={busy}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn btn-sm btn-primary" disabled={busy} data-testid={`annotation-save-${task.id}`}>
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}

/**
 * Annotazioni (interpretazione): vista trasversale del campo `annotation` dei task. Mostra i task che hanno
 * un'annotazione (predefinito), quelli ancora aperti che non ne hanno ("da annotare") oppure tutti, filtrabili per
 * progetto e testo; chi può modificare i task può scrivere o correggere l'annotazione direttamente dall'elenco.
 */
export function AnnotationsPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.annotations') }]);
  const [params, setParams] = useSearchParams();
  const board = useBoardData();
  const canUpdate = useCan(SECTION.tasks, 'update');
  const [editing, setEditing] = useState<number | null>(null);
  const data = board.data;
  const mode = (MODES.includes(params.get('mode') as AnnotationMode) ? params.get('mode') : 'with') as AnnotationMode;
  const projectId = params.get('project') ? Number(params.get('project')) : null;
  const q = params.get('q') ?? '';
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const projectsById = useMemo(() => new Map((data?.projects ?? []).map((project) => [project.id, project])), [data?.projects]);
  const tasks = useMemo(() => (data ? annotationTasks(data.tasks, { projectId, mode, q }) : []), [data, projectId, mode, q]);

  return (
    <section className="annotations-page">
      <PageHeader title={t('nav.annotations')} subtitle={t('annotations.subtitle')} />
      <div className="toolbar" role="group" aria-label={t('annotations.filters')}>
        <div className="segmented" role="group" aria-label={t('annotations.show')}>
          {MODES.map((item) => (
            <button key={item} type="button" aria-pressed={mode === item} className={mode === item ? 'active' : undefined} onClick={() => setParam('mode', item === 'with' ? null : item)} data-testid={`annotations-mode-${item}`}>
              {t(`annotations.mode_${item}`)}
            </button>
          ))}
        </div>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={data?.projects.length ?? 0} value={projectId ?? ''} onChange={(e) => setParam('project', e.target.value || null)} data-testid="annotations-project">
            <option value="">{t('common.all')}</option>
            {(data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <input type="search" value={q} onChange={(e) => setParam('q', e.target.value || null)} placeholder={t('common.search')} aria-label={t('common.search')} />
      </div>

      {board.error && !data ? (
        <ErrorState error={board.error} onRetry={() => void board.reload()} />
      ) : !data ? (
        <Loading />
      ) : tasks.length === 0 ? (
        <EmptyState>{mode === 'with' ? t('annotations.emptyWith') : t('annotations.emptyOther')}</EmptyState>
      ) : (
        <ul className="card-list annotation-list" data-testid="annotation-list">
          {tasks.map((task) => {
            const project = projectsById.get(task.project_id);
            const editable = canUpdate && project?.status === 'open';
            return (
              <li key={task.id} className="card" data-testid={`annotation-${task.id}`}>
                <div className="panel-header">
                  <div>
                    <Link to={`/projects/${task.project_id}/tasks/${task.id}`} className="strong-link card-title">
                      {task.name}
                    </Link>
                    <p className="text-muted text-small">
                      <Icon name="folder" size={12} /> {project?.name ?? `#${task.project_id}`} · <TaskStatusBadge status={task.status} />
                    </p>
                  </div>
                  {editable && editing !== task.id && (
                    <button type="button" className="btn btn-sm" onClick={() => setEditing(task.id)} data-testid={`annotation-edit-${task.id}`}>
                      <Icon name="edit" /> {hasAnnotation(task) ? t('common.edit') : t('annotations.add')}
                    </button>
                  )}
                </div>
                {editing === task.id ? (
                  <AnnotationEditor task={task} onDone={() => setEditing(null)} />
                ) : hasAnnotation(task) ? (
                  <p className="pre-wrap annotation-text">{task.annotation}</p>
                ) : (
                  <p className="text-muted">{t('annotations.none')}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
