import { useState, type FormEvent } from 'react';
import { resourcesApi } from '../../api/endpoints';
import { ABSENCE_TYPES, type AbsenceType } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { AsyncContent, Checkbox, EmptyState, Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDate } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';

function useRemove() {
  const { t } = useI18n();
  return async (action: () => Promise<unknown>, onDone: () => void) => {
    if (!(await confirmDialog({ title: t('common.delete'), message: t('availability.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await action();
      onDone();
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };
}

export function AbsencesPanel({ resourceId }: { resourceId: number }) {
  const { t, lang } = useI18n();
  const state = useAsync(() => resourcesApi.absences(resourceId), [resourceId]);
  const canCreate = useCan(SECTION.absences, 'create');
  const canDelete = useCan(SECTION.absences, 'delete');
  const remove = useRemove();
  const [form, setForm] = useState({ start_date: '', end_date: '', type: 'ferie' as AbsenceType, approved: true, notes: '' });
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await resourcesApi.createAbsence(resourceId, { ...form, notes: form.notes.trim() || null });
      state.setData((list) => [...(list ?? []), created].sort((a, b) => a.start_date.localeCompare(b.start_date)));
      setForm({ ...form, start_date: '', end_date: '', notes: '' });
      toast.success(t('common.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <h2>{t('availability.absences')}</h2>
      {canCreate && (
        <form className="inline-form" onSubmit={submit} aria-label={t('availability.addAbsence')}>
          <Field label={t('common.startDate')}>
            <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value, end_date: form.end_date || e.target.value })} required />
          </Field>
          <Field label={t('common.endDate')}>
            <input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
          </Field>
          <Field label={t('common.type')}>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AbsenceType })}>
              {ABSENCE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`absenceType.${type}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('common.notes')} className="grow">
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <Checkbox label={t('availability.approved')} checked={form.approved} onChange={(approved) => setForm({ ...form, approved })} />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="plus" /> {t('common.add')}
          </button>
        </form>
      )}
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('availability.noAbsences')}</EmptyState>
          ) : (
            <ul className="simple-list">
              {list.map((absence) => (
                <li key={absence.id}>
                  <div>
                    <strong>{t(`absenceType.${absence.type}`)}</strong> {formatDate(absence.start_date, lang)} → {formatDate(absence.end_date, lang)}
                    {!absence.approved && <span className="badge badge-warning">{t('availability.notApproved')}</span>}
                    {absence.notes && <p className="text-muted text-small">{absence.notes}</p>}
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-ghost"
                      aria-label={`${t('common.delete')} ${absence.start_date}`}
                      onClick={() => void remove(() => resourcesApi.removeAbsence(resourceId, absence.id), () => state.setData((l) => l?.filter((a) => a.id !== absence.id)))}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </div>
  );
}

export function PermitsPanel({ resourceId }: { resourceId: number }) {
  const { t, lang } = useI18n();
  const state = useAsync(() => resourcesApi.permits(resourceId), [resourceId]);
  const canCreate = useCan(SECTION.permits, 'create');
  const canDelete = useCan(SECTION.permits, 'delete');
  const remove = useRemove();
  const [form, setForm] = useState({ date: '', start_time: '09:00', end_time: '11:00', approved: true, notes: '' });
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await resourcesApi.createPermit(resourceId, { ...form, notes: form.notes.trim() || null });
      state.setData((list) => [...(list ?? []), created].sort((a, b) => a.date.localeCompare(b.date)));
      setForm({ ...form, date: '', notes: '' });
      toast.success(t('common.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <h2>{t('availability.permits')}</h2>
      {canCreate && (
        <form className="inline-form" onSubmit={submit} aria-label={t('availability.addPermit')}>
          <Field label={t('common.date')}>
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
          </Field>
          <Field label={t('availability.from')}>
            <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required />
          </Field>
          <Field label={t('availability.to')}>
            <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required />
          </Field>
          <Field label={t('common.notes')} className="grow">
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <Checkbox label={t('availability.approved')} checked={form.approved} onChange={(approved) => setForm({ ...form, approved })} />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="plus" /> {t('common.add')}
          </button>
        </form>
      )}
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('availability.noPermits')}</EmptyState>
          ) : (
            <ul className="simple-list">
              {list.map((permit) => (
                <li key={permit.id}>
                  <div>
                    <strong>{formatDate(permit.date, lang)}</strong> {permit.start_time}–{permit.end_time}
                    {!permit.approved && <span className="badge badge-warning">{t('availability.notApproved')}</span>}
                    {permit.notes && <p className="text-muted text-small">{permit.notes}</p>}
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-ghost"
                      aria-label={`${t('common.delete')} ${permit.date}`}
                      onClick={() => void remove(() => resourcesApi.removePermit(resourceId, permit.id), () => state.setData((l) => l?.filter((p) => p.id !== permit.id)))}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </div>
  );
}

export function TravelBlocksPanel({ resourceId }: { resourceId: number }) {
  const { t, lang } = useI18n();
  const state = useAsync(() => resourcesApi.travelBlocks(resourceId), [resourceId]);
  const canCreate = useCan(SECTION.travelBlocks, 'create');
  const canDelete = useCan(SECTION.travelBlocks, 'delete');
  const remove = useRemove();
  const [form, setForm] = useState({ start_date: '', end_date: '', notes: '' });
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await resourcesApi.createTravelBlock(resourceId, { ...form, notes: form.notes.trim() || null });
      state.setData((list) => [...(list ?? []), created].sort((a, b) => a.start_date.localeCompare(b.start_date)));
      setForm({ start_date: '', end_date: '', notes: '' });
      toast.success(t('common.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <h2>{t('availability.travelBlocks')}</h2>
      <p className="text-muted text-small">{t('availability.travelBlocksHint')}</p>
      {canCreate && (
        <form className="inline-form" onSubmit={submit} aria-label={t('availability.addTravelBlock')}>
          <Field label={t('common.startDate')}>
            <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value, end_date: form.end_date || e.target.value })} required />
          </Field>
          <Field label={t('common.endDate')}>
            <input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
          </Field>
          <Field label={t('common.notes')} className="grow">
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="plus" /> {t('common.add')}
          </button>
        </form>
      )}
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('availability.noTravelBlocks')}</EmptyState>
          ) : (
            <ul className="simple-list">
              {list.map((block) => (
                <li key={block.id}>
                  <div>
                    <strong>
                      {formatDate(block.start_date, lang)} → {formatDate(block.end_date, lang)}
                    </strong>
                    {block.notes && <p className="text-muted text-small">{block.notes}</p>}
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-ghost"
                      aria-label={`${t('common.delete')} ${block.start_date}`}
                      onClick={() => void remove(() => resourcesApi.removeTravelBlock(resourceId, block.id), () => state.setData((l) => l?.filter((b) => b.id !== block.id)))}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </div>
  );
}
