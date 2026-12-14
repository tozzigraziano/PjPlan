import { useState, type FormEvent } from 'react';
import type { Resource } from '../../api/types';
import { resourcesApi } from '../../api/endpoints';
import { Modal } from '../../components/Modal';
import { Checkbox, Field } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { hasPermission, RESOURCE_TYPE_PREFIX } from '../../lib/permissions';
import { useAuthStore } from '../../stores/auth';
import { useLookup, useLookupStore } from '../../stores/lookups';
import { toast } from '../../stores/toast';

// Ordine di visualizzazione lun → dom; valori come resources.working_days (0 = domenica)
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const dayKey = (day: number) => `weekdayShort.${day}` as MessageKey;

export function WorkingDays({ days }: { days: number[] }) {
  const { t } = useI18n();
  return <>{WEEK.filter((day) => days.includes(day)).map((day) => t(dayKey(day))).join(' ')}</>;
}

function WorkingDaysPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const { t } = useI18n();
  return (
    <div className="day-picker" role="group" aria-label={t('resources.workingDays')}>
      {WEEK.map((day) => {
        const active = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={active}
            className={active ? 'active' : undefined}
            onClick={() => onChange(active ? value.filter((d) => d !== day) : [...value, day].sort())}
            title={t(`weekday.${day}` as MessageKey)}
          >
            {t(dayKey(day))}
          </button>
        );
      })}
    </div>
  );
}

export function ResourceDialog({ resource, onClose, onSaved }: { resource: Resource | null; onClose: () => void; onSaved: (r: Resource) => void }) {
  const { t } = useI18n();
  const types = useLookup('resourceTypes') ?? [];
  const permissions = useAuthStore((s) => s.permissions);
  const [form, setForm] = useState({
    first_name: resource?.first_name ?? '',
    last_name: resource?.last_name ?? '',
    resource_type_id: (resource?.resource_type_id ?? null) as number | null,
    role_label: resource?.role_label ?? '',
    email: resource?.email ?? '',
    department: resource?.department ?? '',
    color: resource?.color ?? '#2563eb',
    icon: resource?.icon ?? '',
    hours_per_day: String(resource?.hours_per_day ?? 8),
    working_days: resource?.working_days ?? [1, 2, 3, 4, 5],
    hidden: resource?.hidden ?? false,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.resource_type_id === null) return;
    setBusy(true);
    try {
      const body = {
        first_name: form.first_name,
        last_name: form.last_name,
        resource_type_id: form.resource_type_id,
        role_label: form.role_label.trim() || null,
        email: form.email.trim() || null,
        department: form.department.trim() || null,
        color: form.color || null,
        icon: form.icon.trim() || null,
        hours_per_day: Number(form.hours_per_day),
        working_days: form.working_days,
        hidden: form.hidden,
      };
      const saved = resource ? await resourcesApi.update(resource.id, body) : await resourcesApi.create(body);
      useLookupStore.getState().invalidate('resources');
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={resource ? t('resources.edit') : t('resources.new')} onClose={onClose} busy={busy} size="lg">
      <form className="form form-grid" onSubmit={submit}>
        <Field label={t('resources.firstName')}>
          <input value={form.first_name} onChange={(e) => set('first_name', e.target.value)} required maxLength={100} name="first-name" />
        </Field>
        <Field label={t('resources.lastName')}>
          <input value={form.last_name} onChange={(e) => set('last_name', e.target.value)} required maxLength={100} name="last-name" />
        </Field>
        <Field label={t('resources.type')} hint={types.length === 0 ? t('resources.noTypes') : undefined}>
          <select key={types.length} value={form.resource_type_id ?? ''} onChange={(e) => set('resource_type_id', e.target.value ? Number(e.target.value) : null)} required name="resource-type">
            <option value="">{t('common.choose')}</option>
            {types.map((type) => {
              // Le scritture richiedono anche il permesso sulla chiave dinamica resource_type:<id>
              const allowed = hasPermission(permissions, `${RESOURCE_TYPE_PREFIX}${type.id}`, resource ? 'update' : 'create');
              return (
                <option key={type.id} value={type.id} disabled={!allowed && type.id !== resource?.resource_type_id}>
                  {type.name}
                  {allowed ? '' : ` (${t('resources.typeNotPermitted')})`}
                </option>
              );
            })}
          </select>
        </Field>
        <Field label={t('resources.roleLabel')}>
          <input value={form.role_label} onChange={(e) => set('role_label', e.target.value)} maxLength={100} />
        </Field>
        <Field label={t('resources.email')} hint={t('resources.emailHint')} className="span-2">
          <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} maxLength={254} name="email" autoComplete="off" />
        </Field>
        <Field label={t('resources.department')}>
          <input value={form.department} onChange={(e) => set('department', e.target.value)} maxLength={100} />
        </Field>
        <Field label={t('resources.hoursPerDay')}>
          <input type="number" min={0.5} max={24} step={0.5} value={form.hours_per_day} onChange={(e) => set('hours_per_day', e.target.value)} required />
        </Field>
        <div className="field span-2">
          <span className="field-label">{t('resources.workingDays')}</span>
          <WorkingDaysPicker value={form.working_days} onChange={(days) => set('working_days', days)} />
          <span className="field-hint">{t('resources.workingDaysHint')}</span>
        </div>
        <Field label={t('common.color')}>
          <input type="color" value={form.color} onChange={(e) => set('color', e.target.value)} />
        </Field>
        <Field label={t('resources.icon')}>
          <input value={form.icon} onChange={(e) => set('icon', e.target.value)} maxLength={100} />
        </Field>
        <div className="span-2">
          <Checkbox label={t('resources.hiddenLabel')} checked={form.hidden} onChange={(value) => set('hidden', value)} />
        </div>
        <div className="form-actions span-2">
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
