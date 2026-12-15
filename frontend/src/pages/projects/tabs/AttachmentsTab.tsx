import { useRef, useState, type FormEvent } from 'react';
import { attachmentsApi, offersApi, projectsApi } from '../../../api/endpoints';
import { saveFile } from '../../../api/download';
import type { Attachment, AttachmentsConfig } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Modal } from '../../../components/Modal';
import { AsyncContent, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import {
  attachmentFormData,
  attachmentOutcome,
  exceedsLimit,
  formatBytes,
  isWebUrl,
  type AttachmentOutcome,
} from '../../../lib/attachments';
import { confirmDialog } from '../../../lib/confirm';
import { formatDateTime } from '../../../lib/dates';
import { notifyError } from '../../../lib/errors';
import { userLabel } from '../../../lib/format';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useAuthStore, useCan } from '../../../stores/auth';
import { useLookup } from '../../../stores/lookups';
import { toast } from '../../../stores/toast';
import { textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';

/** Messaggio su cosa farà il server del documento (cartella dedicata mostrata solo se nota). */
function outcomeMessage(outcome: AttachmentOutcome, config: AttachmentsConfig | null): string | null {
  const dir = config?.storage_dir ?? null;
  switch (outcome.kind) {
    case 'upload':
      return dir ? 'attachments.outcome.uploadIn' : 'attachments.outcome.upload';
    case 'web':
      return 'attachments.outcome.web';
    case 'copy':
      return dir ? 'attachments.outcome.copyIn' : 'attachments.outcome.copy';
    case 'link':
      return 'attachments.outcome.link';
    case 'link-no-roots':
      return 'attachments.outcome.linkNoRoots';
    default:
      return null;
  }
}

async function downloadAttachment(item: Attachment): Promise<void> {
  if (!item.download_url) return;
  try {
    saveFile(await attachmentsApi.download(item.download_url, item.file_name ?? 'attachment'));
  } catch (error) {
    notifyError(error);
  }
}

function DownloadButton({ item }: { item: Attachment }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={() => void downloadAttachment(item)}
      title={t('attachments.downloadTitle', { name: item.file_name ?? item.title })}
      data-testid="attachment-download"
    >
      <Icon name="download" /> {t('attachments.download')}
    </button>
  );
}

function AttachmentDialog({
  projectId,
  taskId,
  offerId,
  item,
  onClose,
  onSaved,
  onFail,
}: {
  projectId: number;
  /** Task fissato (pannello nel dettaglio task); senza, l'allegato è del progetto e il task è facoltativo. */
  taskId?: number;
  /** Offerta fissata (pannello nell'offerta). */
  offerId?: number;
  item: Attachment | null;
  onClose: () => void;
  onSaved: (item: Attachment) => void;
  onFail: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const scoped = taskId !== undefined || offerId !== undefined;
  const canReadTasks = useCan(SECTION.tasks);
  const canReadOffers = useCan(SECTION.offers);
  const tasks = useAsync(() => (canReadTasks && !scoped ? projectsApi.tasks(projectId) : Promise.resolve([])), [projectId, canReadTasks, scoped]);
  const offers = useAsync(() => (canReadOffers && !scoped ? offersApi.list(projectId) : Promise.resolve([])), [projectId, canReadOffers, scoped]);
  const config = useAsync(() => attachmentsApi.config(), []);
  const [title, setTitle] = useState(item?.title ?? '');
  const [fileName, setFileName] = useState(item?.file_name ?? '');
  const [fileUrl, setFileUrl] = useState(item?.file_url ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [target, setTarget] = useState(item?.task_id != null ? `task:${item.task_id}` : item?.offer_id != null ? `offer:${item.offer_id}` : '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const settings = config.data ?? null;
  const tooLarge = file !== null && settings !== null && exceedsLimit(file, settings.max_mb);
  const pathChanged = item === null || fileUrl.trim() !== (item.file_url ?? '');
  const outcome = attachmentOutcome({ hasFile: file !== null, fileUrl, config: settings });
  const messageKey = file !== null || pathChanged ? outcomeMessage(outcome, settings) : null;

  const pickFile = (chosen: File | undefined) => {
    setFile(chosen ?? null);
    if (chosen && !fileName.trim()) setFileName(chosen.name);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (tooLarge) return;
    setBusy(true);
    try {
      const [kind, rawId] = target.split(':');
      const taskValue = taskId ?? (!scoped && kind === 'task' ? Number(rawId) : null);
      const offerValue = offerId ?? (!scoped && kind === 'offer' ? Number(rawId) : null);
      let body: Record<string, unknown> | FormData;
      if (file) {
        body = attachmentFormData({ title, fileName, notes, taskId: taskValue, offerId: offerValue }, file);
      } else {
        body = {
          title: title.trim(),
          file_name: textOrNull(fileName),
          file_url: textOrNull(fileUrl),
          notes: textOrNull(notes),
          task_id: taskValue,
          offer_id: offerValue,
        };
      }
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
          <span>{t('attachments.intro')}</span>
        </p>
        <div className="form-grid">
          <Field label={t('attachments.titleLabel')} className="span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </Field>
          <Field label={t('attachments.fileName')}>
            <input value={fileName} onChange={(e) => setFileName(e.target.value)} maxLength={255} />
          </Field>
          <Field label={t('attachments.fileUrl')} hint={file ? t('attachments.pathIgnored') : t('attachments.fileUrlHint')}>
            <input value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} maxLength={2000} disabled={file !== null} data-testid="attachment-url" />
          </Field>
          <div className="span-2 attachment-picker">
            <input
              ref={fileInput}
              type="file"
              className="visually-hidden"
              tabIndex={-1}
              data-testid="attachment-file"
              onChange={(event) => {
                pickFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <button type="button" className="btn" onClick={() => fileInput.current?.click()} data-testid="attachment-choose">
              <Icon name="upload" /> {t('attachments.chooseFile')}
            </button>
            <span className="text-muted text-small" data-testid="attachment-chosen">
              {file ? t('attachments.chosenFile', { name: file.name, size: formatBytes(file.size) }) : t('attachments.noFile')}
            </span>
            {file && (
              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => setFile(null)}>
                <Icon name="x" /> {t('attachments.removeChosen')}
              </button>
            )}
          </div>
          {tooLarge && settings && (
            <p className="form-error span-2" role="alert" data-testid="attachment-too-large">
              {t('attachments.fileTooLarge', { max: settings.max_mb })}
            </p>
          )}
          {item?.stored && !file && !pathChanged && (
            <p className="text-muted text-small span-2" data-testid="attachment-stored-hint">
              <Icon name="file" /> {t('attachments.storedFile')}
              {item.size_bytes !== null && ` (${formatBytes(item.size_bytes)})`} — {t('attachments.storedHint')}
            </p>
          )}
          {messageKey && (
            <p className="text-muted text-small span-2" role="status" data-testid="attachment-outcome">
              {t(messageKey as 'attachments.outcome.upload', { dir: settings?.storage_dir ?? '' })}
            </p>
          )}
          {!scoped && (
            <Field label={t('attachments.task')} className="span-2">
              <select value={target} onChange={(e) => setTarget(e.target.value)} data-testid="attachment-level">
                <option value="">{t('attachments.projectLevel')}</option>
                {(tasks.data ?? []).length > 0 && (
                  <optgroup label={t('attachments.levelTasks')}>
                    {(tasks.data ?? []).map((entry) => (
                      <option key={`task:${entry.id}`} value={`task:${entry.id}`}>
                        {entry.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {(offers.data ?? []).length > 0 && (
                  <optgroup label={t('attachments.levelOffers')}>
                    {(offers.data ?? []).map((entry) => (
                      <option key={`offer:${entry.id}`} value={`offer:${entry.id}`}>
                        {entry.title}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </Field>
          )}
          <Field label={t('common.notes')} className="span-2">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={10000} />
          </Field>
        </div>
        <FormActions busy={busy || tooLarge} onCancel={onClose} />
      </form>
    </Modal>
  );
}

interface AttachmentsPanelProps extends ProjectTabProps {
  /** Se presente mostra solo gli allegati di questo task (dettaglio task). */
  taskId?: number;
  /** Se presente mostra solo gli allegati di questa offerta (scheda offerte). */
  offerId?: number;
}

/** Note e documenti allegati del progetto (o di un task, o di un'offerta): file conservati dal server oppure collegamenti/percorsi. */
export function AttachmentsPanel({ project, open, onFail, taskId, offerId }: AttachmentsPanelProps) {
  const { t, lang } = useI18n();
  const me = useAuthStore((state) => state.user);
  const users = useLookup('users') ?? [];
  const canCreate = useCan(SECTION.attachments, 'create') && open;
  const canUpdate = useCan(SECTION.attachments, 'update') && open;
  const canDelete = useCan(SECTION.attachments, 'delete') && open;
  const canReadTasks = useCan(SECTION.tasks);
  const canReadOffers = useCan(SECTION.offers);
  const scoped = taskId !== undefined || offerId !== undefined;
  const state = useAsync(() => attachmentsApi.list(project.id, { taskId, offerId }), [project.id, taskId, offerId]);
  const tasks = useAsync(() => (canReadTasks && !scoped ? projectsApi.tasks(project.id) : Promise.resolve([])), [project.id, canReadTasks, scoped]);
  const offers = useAsync(() => (canReadOffers && !scoped ? offersApi.list(project.id) : Promise.resolve([])), [project.id, canReadOffers, scoped]);
  const [dialog, setDialog] = useState<Attachment | 'new' | null>(null);

  const levelOf = (item: Attachment): string => {
    if (item.task_id != null) return tasks.data?.find((entry) => entry.id === item.task_id)?.name ?? `#${item.task_id}`;
    if (item.offer_id != null) return `${t('attachments.offerPrefix')} ${offers.data?.find((entry) => entry.id === item.offer_id)?.title ?? `#${item.offer_id}`}`;
    return t('attachments.projectLevel');
  };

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
    <div className="panel" data-testid={offerId !== undefined ? `offer-${offerId}-attachments` : taskId === undefined ? 'tab-attachments' : 'task-attachments'}>
      <div className="panel-header">
        <h2>{t('attachments.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="attachment-new">
            <Icon name="plus" /> {t('attachments.new')}
          </button>
        )}
      </div>
      <p className="text-muted text-small">{t('attachments.intro')}</p>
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
                    {!scoped && <th>{t('attachments.task')}</th>}
                    <th>{t('attachments.uploadedBy')}</th>
                    <th>{t('common.notes')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item) => (
                    <tr key={item.id} data-testid={`attachment-row-${item.id}`}>
                      <td>
                        <strong>{item.title}</strong>
                        {item.file_name && <div className="text-muted text-small">{item.file_name}</div>}
                      </td>
                      <td className="break-all">
                        {item.stored ? (
                          <div className="stack-sm">
                            <span className="text-small">
                              <Icon name="file" /> {t('attachments.storedFile')}
                              {item.size_bytes !== null && ` (${formatBytes(item.size_bytes)})`}
                            </span>
                            <DownloadButton item={item} />
                            {item.file_url && <code className="text-muted text-small">{item.file_url}</code>}
                          </div>
                        ) : item.file_url ? (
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
                      {!scoped && <td>{levelOf(item)}</td>}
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
          offerId={offerId}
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
