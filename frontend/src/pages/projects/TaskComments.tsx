import { useState, type FormEvent } from 'react';
import { commentsApi } from '../../api/endpoints';
import type { TaskComment } from '../../api/types';
import { CommentText } from '../../components/CommentText';
import { Icon } from '../../components/Icon';
import { MentionTextarea } from '../../components/MentionTextarea';
import { AsyncContent, EmptyState } from '../../components/ui';
import { useI18n } from '../../i18n';
import { confirmDialog } from '../../lib/confirm';
import { formatDateTime } from '../../lib/dates';
import { isApiError, notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';

function CommentItem({
  comment,
  canEdit,
  canRemove,
  users,
  onChanged,
  onRemoved,
  onFail,
}: {
  comment: TaskComment;
  canEdit: boolean;
  canRemove: boolean;
  users: readonly { id: number; email: string }[];
  onChanged: (comment: TaskComment) => void;
  onRemoved: (comment: TaskComment) => void;
  onFail: (error: unknown) => void;
}) {
  const { t, lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    try {
      onChanged(await commentsApi.update(comment.id, draft.trim()));
      setEditing(false);
      toast.success(t('common.saved'));
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirmDialog({ title: t('comments.delete'), message: t('comments.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await commentsApi.remove(comment.id);
      onRemoved(comment);
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <li className="comment" data-testid={`comment-${comment.id}`}>
      <div className="comment-head">
        <strong>{comment.author_email}</strong>
        <span className="text-muted text-small">
          {formatDateTime(comment.created_at, lang)}
          {comment.updated_at !== comment.created_at && ` · ${t('comments.edited')}`}
        </span>
        {(canEdit || canRemove) && !editing && (
          <span className="row-actions push-left">
            {canEdit && (
              <button type="button" className="btn btn-sm" onClick={() => setEditing(true)} aria-label={t('comments.edit')}>
                <Icon name="edit" />
              </button>
            )}
            {canRemove && (
              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove()} aria-label={t('comments.delete')}>
                <Icon name="trash" />
              </button>
            )}
          </span>
        )}
      </div>
      {editing ? (
        <form className="form" onSubmit={save}>
          <MentionTextarea value={draft} onChange={setDraft} users={users} label={t('comments.edit')} id={`comment-edit-${comment.id}`} autoFocus />
          <div className="form-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => { setEditing(false); setDraft(comment.content); }}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()}>
              {t('common.save')}
            </button>
          </div>
        </form>
      ) : (
        <CommentText content={comment.content} mentions={comment.mentions} />
      )}
    </li>
  );
}

/** Commenti del task con @menzioni (lista, creazione, modifica ed eliminazione per l'autore o chi ha il permesso). */
export function TaskComments({ taskId, projectOpen }: { taskId: number; projectOpen: boolean }) {
  const { t } = useI18n();
  const me = useAuthStore((state) => state.user);
  const canRead = useCan(SECTION.taskComments, 'read');
  const canCreate = useCan(SECTION.taskComments, 'create');
  const canUpdate = useCan(SECTION.taskComments, 'update');
  const canDelete = useCan(SECTION.taskComments, 'delete');
  const users = (useLookup('users') ?? []).filter((user) => user.is_active);
  const state = useAsync(() => (canRead ? commentsApi.list(taskId) : Promise.resolve([])), [taskId, canRead]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  if (!canRead) return null;

  const fail = (error: unknown) => {
    notifyError(error);
    if (isApiError(error, 'PROJECT_CLOSED')) void state.reload();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const created = await commentsApi.create(taskId, text.trim());
      state.setData((list) => [...(list ?? []), created]);
      setText('');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel" data-testid="task-comments">
      <h2>{t('comments.title')}</h2>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('comments.empty')}</EmptyState>
          ) : (
            <ul className="comment-list">
              {list.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  canEdit={projectOpen && (comment.author_id === me?.id || canUpdate)}
                  canRemove={projectOpen && (comment.author_id === me?.id || canDelete)}
                  users={users}
                  onChanged={(updated) => state.setData((current) => current?.map((item) => (item.id === updated.id ? updated : item)))}
                  onRemoved={(removed) => state.setData((current) => current?.filter((item) => item.id !== removed.id))}
                  onFail={fail}
                />
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {projectOpen && canCreate && (
        <form className="form comment-form" onSubmit={submit}>
          <MentionTextarea value={text} onChange={setText} users={users} label={t('comments.new')} hint={t('comments.mentionHint')} id={`comment-new-${taskId}`} />
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()} data-testid="comment-submit">
              <Icon name="plus" /> {t('comments.add')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
