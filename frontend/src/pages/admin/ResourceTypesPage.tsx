import { useState, type FormEvent } from 'react';
import { resourceTypesApi } from '../../api/endpoints';
import type { ResourceType } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { Modal } from '../../components/Modal';
import { AsyncContent, ColorDot, EmptyState, Field, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { useLookupStore } from '../../stores/lookups';
import { toast } from '../../stores/toast';

function TypeDialog({ type, onClose, onSaved }: { type: ResourceType | null; onClose: () => void; onSaved: (t: ResourceType) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(type?.name ?? '');
  const [color, setColor] = useState(type?.color ?? '#3b82f6');
  const [description, setDescription] = useState(type?.description ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { name, color: color || null, description: description.trim() || null };
      const saved = type ? await resourceTypesApi.update(type.id, body) : await resourceTypesApi.create(body);
      toast.success(type ? t('common.saved') : t('resourceTypes.createdHint'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={type ? t('resourceTypes.edit') : t('resourceTypes.new')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        </Field>
        <Field label={t('common.color')}>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </Field>
        <Field label={t('common.description')}>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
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

export function ResourceTypesPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.groupAdmin') }, { label: t('nav.resourceTypes') }]);
  const state = useAsync(() => resourceTypesApi.list(), []);
  const canCreate = useCan(SECTION.resourceTypes, 'create');
  const canUpdate = useCan(SECTION.resourceTypes, 'update');
  const canDelete = useCan(SECTION.resourceTypes, 'delete');
  const [editing, setEditing] = useState<ResourceType | 'new' | null>(null);

  const remove = async (type: ResourceType) => {
    if (!(await confirmDialog({ title: t('resourceTypes.delete'), message: t('common.deleteConfirm', { name: type.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await resourceTypesApi.remove(type.id);
      state.setData((list) => list?.filter((item) => item.id !== type.id));
      useLookupStore.getState().invalidate('resourceTypes');
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section>
      <PageHeader
        title={t('nav.resourceTypes')}
        subtitle={t('resourceTypes.subtitle')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Icon name="plus" /> {t('resourceTypes.new')}
            </button>
          )
        }
      />
      <AsyncContent state={state}>
        {(types) =>
          types.length === 0 ? (
            <EmptyState>{t('resourceTypes.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('common.description')}</th>
                    <th>{t('resourceTypes.permissionKey')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {types.map((type) => (
                    <tr key={type.id}>
                      <td>
                        <ColorDot color={type.color} /> {type.name}
                      </td>
                      <td>{type.description ?? '—'}</td>
                      <td>
                        <code>{type.permission_key}</code>
                      </td>
                      <td className="col-actions">
                        {canUpdate && (
                          <button type="button" className="btn btn-sm" onClick={() => setEditing(type)} aria-label={`${t('common.edit')} ${type.name}`}>
                            <Icon name="edit" />
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(type)} aria-label={`${t('common.delete')} ${type.name}`}>
                            <Icon name="trash" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </AsyncContent>
      {editing && (
        <TypeDialog
          type={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            state.setData((list) =>
              list?.some((item) => item.id === saved.id) ? list.map((item) => (item.id === saved.id ? saved : item)) : [...(list ?? []), saved],
            );
            useLookupStore.getState().invalidate('resourceTypes');
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}
