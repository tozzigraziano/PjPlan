import { useState, type FormEvent } from 'react';
import { projectUpdatesApi } from '../../../api/endpoints';
import type { ProjectUpdate } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Markdown } from '../../../components/Markdown';
import { MarkdownTextarea } from '../../../components/MarkdownTextarea';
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

function UpdateDialog({ projectId, update, onClose, onSaved, onFail }: { projectId: number; update: ProjectUpdate | null; onClose: () => void; onSaved: (update: ProjectUpdate) => void; onFail: (error: unknown) => void }) {
  const { t } = useI18n();
  const [title, setTitle] = useState(update?.title ?? '');
  const [content, setContent] = useState(update?.content ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { title: title.trim(), content: textOrNull(content) };
      const saved = update ? await projectUpdatesApi.update(projectId, update.id, body) : await projectUpdatesApi.create(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={update ? t('updates.edit') : t('updates.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <Field label={t('updates.titleLabel')}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('updates.content')} hint={t('common.markdownHint')}>
          <MarkdownTextarea value={content} onValueChange={setContent} rows={8} maxLength={100000} />
        </Field>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** Aggiornamenti di progetto (contenuto Markdown, autore = utente che li ha pubblicati). */
export function UpdatesTab({ project, open, onFail }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const me = useAuthStore((state) => state.user);
  const users = useLookup('users') ?? [];
  const canCreate = useCan(SECTION.projectUpdates, 'create') && open;
  const canUpdate = useCan(SECTION.projectUpdates, 'update') && open;
  const canDelete = useCan(SECTION.projectUpdates, 'delete') && open;
  const state = useAsync(() => projectUpdatesApi.list(project.id), [project.id]);
  const [dialog, setDialog] = useState<ProjectUpdate | 'new' | null>(null);

  const remove = async (update: ProjectUpdate) => {
    if (!(await confirmDialog({ title: t('updates.delete'), message: t('common.deleteConfirm', { name: update.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await projectUpdatesApi.remove(project.id, update.id);
      state.setData((list) => list?.filter((entry) => entry.id !== update.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid="tab-updates">
      <div className="panel-header">
        <h2>{t('updates.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="update-new">
            <Icon name="plus" /> {t('updates.new')}
          </button>
        )}
      </div>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('updates.empty')}</EmptyState>
          ) : (
            <ul className="record-list">
              {list.map((update) => (
                <li key={update.id} className="record" data-testid={`update-${update.id}`}>
                  <div className="record-head">
                    <strong>{update.title}</strong>
                    <span className="text-muted text-small">
                      {userLabel(update.author_id, users, me)} · {formatDateTime(update.created_at, lang)}
                    </span>
                    <span className="push-left">
                      <EditDeleteButtons name={update.title} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setDialog(update)} onDelete={() => void remove(update)} />
                    </span>
                  </div>
                  <Markdown source={update.content} />
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {dialog && (
        <UpdateDialog
          projectId={project.id}
          update={dialog === 'new' ? null : dialog}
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
