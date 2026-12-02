import { useState, type FormEvent } from 'react';
import { interventionsApi } from '../../../api/endpoints';
import type { Intervention } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Modal } from '../../../components/Modal';
import { AsyncContent, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { confirmDialog } from '../../../lib/confirm';
import { formatDate, formatHours, todayISO } from '../../../lib/dates';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useCan } from '../../../stores/auth';
import { resourceName, useLookup } from '../../../stores/lookups';
import { toast } from '../../../stores/toast';
import { numberOrNull, textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';

function InterventionDialog({
  projectId,
  item,
  onClose,
  onSaved,
  onFail,
}: {
  projectId: number;
  item: Intervention | null;
  onClose: () => void;
  onSaved: (item: Intervention) => void;
  onFail: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const resources = (useLookup('resources') ?? []).filter((resource) => !resource.hidden || resource.id === item?.resource_id);
  const [date, setDate] = useState(item?.date ?? todayISO());
  const [description, setDescription] = useState(item?.description ?? '');
  const [hours, setHours] = useState(item?.hours != null ? String(item.hours) : '');
  const [resourceId, setResourceId] = useState(item?.resource_id != null ? String(item.resource_id) : '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { date, description: description.trim(), hours: numberOrNull(hours), resource_id: resourceId ? Number(resourceId) : null, notes: textOrNull(notes) };
      const saved = item ? await interventionsApi.update(projectId, item.id, body) : await interventionsApi.create(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? t('interventions.edit') : t('interventions.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <Field label={t('common.date')}>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label={t('interventions.hours')}>
            <input type="number" min={0} max={1000000} step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
          </Field>
          <Field label={t('interventions.resource')} className="span-2">
            <select value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
              <option value="">{t('common.none')}</option>
              {resources.map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resourceName(resource)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('common.description')} className="span-2">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} required maxLength={10000} />
          </Field>
          <Field label={t('common.notes')} className="span-2">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={10000} />
          </Field>
        </div>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** Interventi eseguiti sul progetto (data, descrizione, ore, risorsa, note). */
export function InterventionsTab({ project, open, onFail }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const canCreate = useCan(SECTION.interventions, 'create') && open;
  const canUpdate = useCan(SECTION.interventions, 'update') && open;
  const canDelete = useCan(SECTION.interventions, 'delete') && open;
  const resources = useLookup('resources') ?? [];
  const state = useAsync(() => interventionsApi.list(project.id), [project.id]);
  const [dialog, setDialog] = useState<Intervention | 'new' | null>(null);

  const remove = async (item: Intervention) => {
    if (!(await confirmDialog({ title: t('interventions.delete'), message: t('common.deleteConfirm', { name: formatDate(item.date, lang) }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await interventionsApi.remove(project.id, item.id);
      state.setData((list) => list?.filter((entry) => entry.id !== item.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid="tab-interventions">
      <div className="panel-header">
        <h2>{t('interventions.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="intervention-new">
            <Icon name="plus" /> {t('interventions.new')}
          </button>
        )}
      </div>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('interventions.empty')}</EmptyState>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('common.date')}</th>
                      <th>{t('common.description')}</th>
                      <th className="col-num">{t('interventions.hours')}</th>
                      <th>{t('interventions.resource')}</th>
                      <th>{t('common.notes')}</th>
                      <th className="col-actions">{t('common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDate(item.date, lang)}</td>
                        <td className="pre-wrap">{item.description}</td>
                        <td className="col-num">{item.hours != null ? `${formatHours(item.hours, lang)} h` : '—'}</td>
                        <td>{item.resource_id != null ? resourceName(resources.find((r) => r.id === item.resource_id)) : '—'}</td>
                        <td className="pre-wrap">{item.notes ?? '—'}</td>
                        <td className="col-actions">
                          <EditDeleteButtons name={formatDate(item.date, lang)} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setDialog(item)} onDelete={() => void remove(item)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-muted text-small">
                {t('interventions.total', { hours: formatHours(list.reduce((sum, item) => sum + (item.hours ?? 0), 0), lang) })}
              </p>
            </>
          )
        }
      </AsyncContent>
      {dialog && (
        <InterventionDialog
          projectId={project.id}
          item={dialog === 'new' ? null : dialog}
          onClose={() => setDialog(null)}
          onFail={onFail}
          onSaved={(saved) => {
            state.setData((list) => {
              const current = list ?? [];
              const next = current.some((entry) => entry.id === saved.id) ? current.map((entry) => (entry.id === saved.id ? saved : entry)) : [...current, saved];
              return next.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
            });
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
