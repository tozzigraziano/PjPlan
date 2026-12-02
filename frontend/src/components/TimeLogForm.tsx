import { useState, type FormEvent } from 'react';
import { timeLogsApi } from '../api/endpoints';
import type { Slot, Task, TimeLog } from '../api/types';
import { useI18n } from '../i18n';
import { formatHours, todayISO } from '../lib/dates';
import { notifyError } from '../lib/errors';
import { useAuthStore } from '../stores/auth';
import { resourceName, useLookup } from '../stores/lookups';
import { toast } from '../stores/toast';
import { Icon } from './Icon';
import { Field } from './ui';

interface TimeLogFormProps {
  task: Task;
  slots: Slot[];
  disabled: boolean;
  onSaved: (log: TimeLog, task: Task) => void;
}

/** Registrazione ore: risorsa (di default quella collegata all'utente), data, ore, slot facoltativo, note. */
export function TimeLogForm({ task, slots, disabled, onSaved }: TimeLogFormProps) {
  const { t, lang } = useI18n();
  const me = useAuthStore((s) => s.user);
  const resources = useLookup('resources') ?? [];
  const [resourceId, setResourceId] = useState<number | null>(me?.resource_id ?? null);
  const [date, setDate] = useState(todayISO());
  const [hours, setHours] = useState('');
  const [slotId, setSlotId] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const resourceSlots = slots.filter((slot) => slot.resource_id === resourceId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await timeLogsApi.create(task.id, {
        ...(resourceId ? { resource_id: resourceId } : {}),
        date,
        hours: Number(hours),
        slot_id: slotId ? Number(slotId) : null,
        notes: notes.trim() || null,
      });
      onSaved(result.time_log, result.task);
      setHours('');
      setNotes('');
      // Le ore oltre il pianificato non sono bloccate: l'eccedenza viene segnalata
      if (result.task.over_planned) toast.warning(t('timeLogs.savedOverPlanned', { hours: formatHours(result.task.excess_hours, lang) }));
      else toast.success(t('timeLogs.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="inline-form" onSubmit={submit} aria-label={t('timeLogs.add')} data-testid="time-log-form">
      <Field label={t('slots.resource')}>
        <select key={resources.length} value={resourceId ?? ''} onChange={(e) => {
          setResourceId(e.target.value ? Number(e.target.value) : null);
          setSlotId('');
        }} required disabled={disabled}>
          <option value="">{t('slots.chooseResource')}</option>
          {resources.map((resource) => (
            <option key={resource.id} value={resource.id}>
              {resourceName(resource)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('common.date')}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={disabled} />
      </Field>
      <Field label={t('timeLogs.hours')}>
        <input type="number" min={0.25} max={24} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} required disabled={disabled} name="log-hours" />
      </Field>
      <Field label={t('timeLogs.slot')}>
        <select value={slotId} onChange={(e) => setSlotId(e.target.value)} disabled={disabled || resourceSlots.length === 0}>
          <option value="">{t('common.none')}</option>
          {resourceSlots.map((slot) => (
            <option key={slot.id} value={slot.id}>
              {slot.start_date} → {slot.end_date}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('common.notes')} className="grow">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} disabled={disabled} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={busy || disabled}>
        <Icon name="plus" /> {t('timeLogs.add')}
      </button>
    </form>
  );
}
