import { useState, type FormEvent } from 'react';
import { leaveRequestsApi } from '../../api/endpoints';
import { ABSENCE_TYPES, type AbsenceType, type LeaveRequest } from '../../api/types';
import { confirmDialog, promptDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { AsyncContent, EmptyState, Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDate } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { isOwnScope, SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { resourceName, useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';

function LeaveRequestForm({ resourceId, onCreated }: { resourceId?: number; onCreated: (request: LeaveRequest) => void }) {
  const { t } = useI18n();
  const me = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);
  const own = isOwnScope(permissions, SECTION.leaveRequests);
  const resources = useLookup('resources') ?? [];
  const [targetId, setTargetId] = useState<number | null>(resourceId ?? me?.resource_id ?? null);
  const [mode, setMode] = useState<'days' | 'hours'>('days');
  const [form, setForm] = useState({ type: 'ferie' as AbsenceType, start_date: '', end_date: '', start_time: '09:00', end_time: '13:00', notes: '' });
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = {
        ...(targetId && !own ? { resource_id: targetId } : {}),
        type: form.type,
        start_date: form.start_date,
        end_date: mode === 'days' ? form.end_date || null : null,
        start_time: mode === 'hours' ? form.start_time : null,
        end_time: mode === 'hours' ? form.end_time : null,
        notes: form.notes.trim() || null,
      };
      onCreated(await leaveRequestsApi.create(body));
      setForm({ ...form, start_date: '', end_date: '', notes: '' });
      toast.success(t('leave.created'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="inline-form" onSubmit={submit} aria-label={t('leave.new')} data-testid="leave-form">
      {resourceId === undefined && !own && (
        <Field label={t('slots.resource')}>
          <select key={resources.length} value={targetId ?? ''} onChange={(e) => setTargetId(e.target.value ? Number(e.target.value) : null)} required>
            <option value="">{t('slots.chooseResource')}</option>
            {resources.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceName(resource)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={t('common.type')}>
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AbsenceType })}>
          {ABSENCE_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`absenceType.${type}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('leave.mode')}>
        <select value={mode} onChange={(e) => setMode(e.target.value as 'days' | 'hours')}>
          <option value="days">{t('leave.modeDays')}</option>
          <option value="hours">{t('leave.modeHours')}</option>
        </select>
      </Field>
      <Field label={mode === 'days' ? t('common.startDate') : t('common.date')}>
        <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
      </Field>
      {mode === 'days' ? (
        <Field label={t('common.endDate')}>
          <input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
        </Field>
      ) : (
        <>
          <Field label={t('availability.from')}>
            <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required />
          </Field>
          <Field label={t('availability.to')}>
            <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required />
          </Field>
        </>
      )}
      <Field label={t('common.notes')} className="grow">
        <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={busy || (!own && !targetId)}>
        <Icon name="plus" /> {t('leave.submit')}
      </button>
    </form>
  );
}

/** Richieste ferie/permessi con workflow di approvazione (approve/reject per i ruoli autorizzati). */
export function LeaveRequestsPanel({ resourceId }: { resourceId?: number }) {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState('pending');
  const state = useAsync(
    () => leaveRequestsApi.list({ ...(status ? { status } : {}), ...(resourceId ? { resource_id: resourceId } : {}) }),
    [status, resourceId],
  );
  const resources = useLookup('resources') ?? [];
  const canCreate = useCan(SECTION.leaveRequests, 'create');
  const canApprove = useCan(SECTION.leaveRequests, 'approve');
  const canDelete = useCan(SECTION.leaveRequests, 'delete');

  const replace = (request: LeaveRequest) =>
    state.setData((list) => (status && request.status !== status ? list?.filter((item) => item.id !== request.id) : list?.map((item) => (item.id === request.id ? request : item))));

  const decide = async (request: LeaveRequest, decision: 'approve' | 'reject') => {
    const notes = await promptDialog({
      title: decision === 'approve' ? t('leave.approve') : t('leave.reject'),
      message: decision === 'approve' ? t('leave.approveConfirm') : t('leave.rejectConfirm'),
      inputLabel: t('leave.adminNotes'),
      confirmLabel: decision === 'approve' ? t('leave.approve') : t('leave.reject'),
      danger: decision === 'reject',
    });
    if (notes === null) return;
    try {
      const result = decision === 'approve' ? await leaveRequestsApi.approve(request.id, notes || undefined) : await leaveRequestsApi.reject(request.id, notes || undefined);
      replace(result.leave_request);
      toast.success(decision === 'approve' ? t('leave.approved') : t('leave.rejected'));
    } catch (error) {
      notifyError(error);
    }
  };

  const remove = async (request: LeaveRequest) => {
    if (!(await confirmDialog({ title: t('leave.delete'), message: t('leave.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await leaveRequestsApi.remove(request.id);
      state.setData((list) => list?.filter((item) => item.id !== request.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  const period = (request: LeaveRequest) =>
    request.start_time
      ? `${formatDate(request.start_date, lang)} ${request.start_time}–${request.end_time}`
      : `${formatDate(request.start_date, lang)}${request.end_date && request.end_date !== request.start_date ? ` → ${formatDate(request.end_date, lang)}` : ''}`;

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>{t('nav.leaveRequests')}</h2>
        <label className="inline-field">
          <span>{t('common.status')}</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">{t('leaveStatus.pending')}</option>
            <option value="approved">{t('leaveStatus.approved')}</option>
            <option value="rejected">{t('leaveStatus.rejected')}</option>
            <option value="">{t('common.all')}</option>
          </select>
        </label>
      </div>
      {canCreate && <LeaveRequestForm resourceId={resourceId} onCreated={(request) => state.setData((list) => (!status || status === 'pending' ? [request, ...(list ?? [])] : list))} />}
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('leave.empty')}</EmptyState>
          ) : (
            <ul className="simple-list">
              {list.map((request) => (
                <li key={request.id} data-testid={`leave-${request.id}`}>
                  <div>
                    <strong>{t(`absenceType.${request.type}`)}</strong> · {period(request)}{' '}
                    <span className={`badge badge-leave-${request.status}`}>{t(`leaveStatus.${request.status}`)}</span>
                    {resourceId === undefined && <span className="text-muted"> · {resourceName(resources.find((r) => r.id === request.resource_id))}</span>}
                    {request.notes && <p className="text-muted text-small">{request.notes}</p>}
                    {request.admin_notes && (
                      <p className="text-small">
                        {t('leave.adminNotes')}: {request.admin_notes}
                      </p>
                    )}
                  </div>
                  <div className="row-actions">
                    {canApprove && request.status === 'pending' && (
                      <>
                        <button type="button" className="btn btn-sm btn-success" onClick={() => void decide(request, 'approve')}>
                          <Icon name="check" /> {t('leave.approve')}
                        </button>
                        <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void decide(request, 'reject')}>
                          <Icon name="x" /> {t('leave.reject')}
                        </button>
                      </>
                    )}
                    {canDelete && request.status !== 'approved' && (
                      <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(request)} aria-label={t('leave.delete')}>
                        <Icon name="trash" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </div>
  );
}
