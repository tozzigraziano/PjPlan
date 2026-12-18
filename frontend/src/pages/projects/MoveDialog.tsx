import { useState, type FormEvent } from 'react';
import { foldersApi, tasksApi } from '../../api/endpoints';
import type { Revision, Task, TaskFolder } from '../../api/types';
import { Modal } from '../../components/Modal';
import { Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { folderOptions } from '../../lib/taskFolders';
import { toast } from '../../stores/toast';

interface MoveDialogProps {
  /** Task o cartella da spostare */
  item: { kind: 'task'; task: Task } | { kind: 'folder'; folder: TaskFolder };
  folders: TaskFolder[];
  revisions: Revision[];
  onClose: () => void;
  onMoved: () => void;
}

const toNumber = (value: string) => (value ? Number(value) : null);

/**
 * Alternativa da tastiera al trascinamento (feedback 50): sposta un task o una cartella in una revisione e/o in una
 * cartella scelta da elenco. L'elemento va in fondo alla destinazione (per l'ordine: frecce su/giù).
 */
export function MoveDialog({ item, folders, revisions, onClose, onMoved }: MoveDialogProps) {
  const { t } = useI18n();
  const isTask = item.kind === 'task';
  const current = isTask ? item.task : item.folder;
  const [revisionId, setRevisionId] = useState<number | null>(current.revision_id);
  const [folderId, setFolderId] = useState<number | null>(isTask ? item.task.folder_id : item.folder.parent_id);
  const [busy, setBusy] = useState(false);

  // Cartelle scelte: della revisione di destinazione; una cartella non può finire dentro di sé né nelle sue sottocartelle
  const options = folderOptions(folders, revisionId, isTask ? null : item.folder.id);

  const changeRevision = (next: number | null) => {
    setRevisionId(next);
    setFolderId(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (isTask) await tasksApi.move(item.task.id, { revision_id: revisionId, folder_id: folderId, before_task_id: null });
      else {
        await foldersApi.update(item.folder.id, {
          parent_id: folderId,
          ...(folderId === null ? { revision_id: revisionId } : {}),
          before_folder_id: null,
        });
      }
      toast.success(t('tree.moved'));
      onMoved();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isTask ? t('tree.moveTask') : t('tree.moveFolder')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <p className="text-small">
          <strong>{isTask ? item.task.name : item.folder.name}</strong>
        </p>
        <Field label={t('tasks.revision')}>
          <select value={revisionId ?? ''} onChange={(e) => changeRevision(toNumber(e.target.value))} name="move-revision">
            <option value="">{t('tasks.noRevision')}</option>
            {revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                {revision.code}
                {revision.title ? ` – ${revision.title}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={isTask ? t('tasks.folder') : t('folders.parent')} hint={t('tree.moveHint')}>
          <select value={folderId ?? ''} onChange={(e) => setFolderId(toNumber(e.target.value))} name="move-folder">
            <option value="">{isTask ? t('tasks.noFolder') : t('folders.parentRoot')}</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t('tree.move')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
