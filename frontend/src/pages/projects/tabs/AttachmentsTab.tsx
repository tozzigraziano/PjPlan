import { useState, type FormEvent } from 'react';
import { attachmentsApi, projectsApi } from '../../../api/endpoints';
import type { Attachment } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Modal } from '../../../components/Modal';
import { AsyncContent, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { confirmDialog } from '../../../lib/confirm';
import { formatDateTime } from '../../../lib/dates';
import { userLabel } from '../../../lib/format';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useAuthStore, useCan } from '../../../stores/auth';
import { useLookup } from '../../../stores/lookups';
import { toast } from '../../../stores/toast';
import { textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';

const isWebUrl = (value: string): boolean => /^https?:\/\//i.test(value.trim());

function AttachmentDialog({
  projectId,
  taskId,
  item,
  onClose,
  onSaved,
  onFail,
}: {
  projectId: number;
  /** Task fissato (pannello nel dettaglio task); senza, l'allegato è del progetto e il task è facoltativo. */
  taskId?: number;
  item: Attachment | null;
  onClose: () => void;
  onSaved: (item: Attachment) => void;
  onFail: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const canReadTasks = useCan(SECTION.tasks);
  const tasks = useAsync(() => (canReadTasks && taskId === undefined ? projectsApi.tasks(projectId) : Promise.resolve([])), [projectId, canReadTasks, taskId]);
  const [title, setTitle] = useState(item?.title ?? '');
  const [fileName, setFileName] = useState(item?.file_name ?? '');
  const [fileUrl, setFileUrl] = useState(item?.file_url ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [task, setTask] = useState(item?.task_id != null ? String(item.task_id) : '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        file_name: textOrNull(fileName),
        file_url: textOrNull(fileUrl),
        notes: textOrNull(notes),
        task_id: taskId ?? (task ? Number(task) : null),
      };
      const saved = item ? await attachmentsApi.update(projectId, item.id, body) : await attachmentsApi.create(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? t('attachments.edit') : t('attachments.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <p className="banner banner-info">
          <Icon name="link" />
          <span>{t('attachments.linkOnly')}</span>
        </p>
        <div className="form-grid">
          <Field label={t('attachments.titleLabel')} className="span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </Field>
          <Field label={t('attachments.fileName')}>
            <input value={fileName} onChange={(e) => setFileName(e.target.value)} maxLength={255} />
          </Field>
          <Field label={t('attachments.fileUrl')} hint={t('attachments.fileUrlHint')}>
            <input value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} maxLength={2000} />
          </Field>
          {taskId === undefined && (
            <Field label={t('attachments.task')} className="span-2">
              <select value={task} onChange={(e) => setTask(e.target.value)}>
                <option value="">{t('attachments.projectLevel')}</option>
                {(tasks.data ?? []).map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t('common.notes')} className="span-2">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={10000} />
          </Field>
        </div>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

interface AttachmentsPanelProps extends ProjectTabProps {
  /** Se presente mostra solo gli allegati di questo task (dettaglio task). */
  taskId?: number;
}

/** Note e documenti allegati del progetto (o di un task): il backend conserva solo titolo, nome e link/percorso. */
export function AttachmentsPanel({ project, open, onFail, taskId }: AttachmentsPanelProps) {
  const { t, lang } = useI18n();
  const me = useAuthStore((state) => state.user);
  const users = useLookup('users') ?? [];
  const canCreate = useCan(SECTION.attachments, 'create') && open;
  const canUpdate = useCan(SECTION.attachments, 'update') && open;
  const canDelete = useCan(SECTION.attachments, 'delete') && open;
  const canReadTasks = useCan(SECTION.tasks);
  const state = useAsync(() => attachmentsApi.list(project.id, taskId), [project.id, taskId]);
  const tasks = useAsync(() => (canReadTasks && taskId === undefined ? projectsApi.tasks(project.id) : Promise.resolve([])), [project.id, canReadTasks, taskId]);
  const [dialog, setDialog] = useState<Attachment | 'new' | null>(null);

  const remove = async (item: Attachment) => {
    if (!(await confirmDialog({ title: t('attachments.delete'), message: t('common.deleteConfirm', { name: item.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await attachmentsApi.remove(project.id, item.id);
      state.setData((list) => list?.filter((entry) => entry.id !== item.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid={taskId === undefined ? 'tab-attachments' : 'task-attachments'}>
      <div className="panel-header">
        <h2>{t('attachments.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="attachment-new">
            <Icon name="plus" /> {t('attachments.new')}
          </button>
        )}
      </div>
      <p className="text-muted text-small">{t('attachments.linkOnly')}</p>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('attachments.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('attachments.titleLabel')}</th>
                    <th>{t('attachments.fileUrl')}</th>
                    {taskId === undefined && <th>{t('attachments.task')}</th>}
                    <th>{t('attachments.uploadedBy')}</th>
                    <th>{t('common.notes')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.title}</strong>
                        {item.file_name && <div className="text-muted text-small">{item.file_name}</div>}
                      </td>
                      <td className="break-all">
                        {item.file_url ? (
                          isWebUrl(item.file_url) ? (
                            <a href={item.file_url} target="_blank" rel="noopener noreferrer">
                              {item.file_url}
                            </a>
                          ) : (
                            <code>{item.file_url}</code>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      {taskId === undefined && (
                        <td>{item.task_id != null ? (tasks.data?.find((entry) => entry.id === item.task_id)?.name ?? `#${item.task_id}`) : t('attachments.projectLevel')}</td>
                      )}
                      <td>
                        {userLabel(item.uploaded_by, users, me)}
                        <div className="text-muted text-small">{formatDateTime(item.created_at, lang)}</div>
                      </td>
                      <td className="pre-wrap">{item.notes ?? '—'}</td>
                      <td className="col-actions">
                        <EditDeleteButtons name={item.title} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setDialog(item)} onDelete={() => void remove(item)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </AsyncContent>
      {dialog && (
        <AttachmentDialog
          projectId={project.id}
          taskId={taskId}
          item={dialog === 'new' ? null : dialog}
          onClose={() => setDialog(null)}
          onFail={onFail}
          onSaved={(saved) => {
            state.setData((list) => {
              const current = list ?? [];
              return current.some((entry) => entry.id === saved.id) ? current.map((entry) => (entry.id === saved.id ? saved : entry)) : [saved, ...current];
            });
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

export const AttachmentsTab = AttachmentsPanel;
