import { useState, type FormEvent } from 'react';
import { foldersApi, projectsApi } from '../../api/endpoints';
import type { Revision, TaskFolder } from '../../api/types';
import { Modal } from '../../components/Modal';
import { Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { folderOptions } from '../../lib/taskFolders';
import { toast } from '../../stores/toast';

interface FolderDialogProps {
  projectId: number;
  /** null = nuova cartella */
  folder: TaskFolder | null;
  folders: TaskFolder[];
  revisions: Revision[];
  defaultRevisionId: number | null;
  defaultParentId: number | null;
  onClose: () => void;
  onSaved: (folder: TaskFolder) => void;
}

const toNumber = (value: string) => (value ? Number(value) : null);

/**
 * Crea o modifica una cartella (raggruppamento organizzativo dei task): nome, revisione e cartella padre.
 * Una sottocartella segue la revisione del padre; cambiando la revisione di una cartella si spostano anche i suoi contenuti.
 */
export function FolderDialog({ projectId, folder, folders, revisions, defaultRevisionId, defaultParentId, onClose, onSaved }: FolderDialogProps) {
  const { t } = useI18n();
  const parentOfNew = defaultParentId === null ? undefined : folders.find((item) => item.id === defaultParentId);
  const [name, setName] = useState(folder?.name ?? '');
  const [parentId, setParentId] = useState<number | null>(folder ? folder.parent_id : defaultParentId);
  const [revisionId, setRevisionId] = useState<number | null>(folder ? folder.revision_id : (parentOfNew?.revision_id ?? defaultRevisionId));
  const [busy, setBusy] = useState(false);

  const options = folderOptions(folders, revisionId, folder?.id ?? null);

  const changeRevision = (next: number | null) => {
    setRevisionId(next);
    // La cartella padre deve essere della stessa revisione
    if (parentId !== null && folders.find((item) => item.id === parentId)?.revision_id !== next) setParentId(null);
  };

  const changeParent = (next: number | null) => {
    setParentId(next);
    const parent = next === null ? undefined : folders.find((item) => item.id === next);
    if (parent) setRevisionId(parent.revision_id);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      // Con un padre la revisione è quella del padre: non si invia
      const body = { name: name.trim(), parent_id: parentId, ...(parentId === null ? { revision_id: revisionId } : {}) };
      const saved = folder ? await foldersApi.update(folder.id, body) : await projectsApi.createFolder(projectId, body);
      toast.success(folder ? t('common.saved') : t('folders.created'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={folder ? t('folders.edit') : t('folders.new')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('folders.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} name="folder-name" autoFocus />
        </Field>
        <Field label={t('tasks.revision')} hint={folder ? t('folders.revisionMoveHint') : undefined}>
          <select value={revisionId ?? ''} onChange={(e) => changeRevision(toNumber(e.target.value))} name="folder-revision">
            <option value="">{t('tasks.noRevision')}</option>
            {revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                {revision.code}
                {revision.title ? ` – ${revision.title}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('folders.parent')}>
          <select value={parentId ?? ''} onChange={(e) => changeParent(toNumber(e.target.value))} name="folder-parent">
            <option value="">{t('folders.parentRoot')}</option>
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
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {folder ? t('common.save') : t('common.create')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
