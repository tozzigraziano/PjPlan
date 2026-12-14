import { useEffect, useState, type FormEvent } from 'react';
import { slotsApi } from '../api/endpoints';
import type { ISODate, Resource, Slot, SlotEvaluation, SlotWriteResult, Task, DeletedWithTask } from '../api/types';
import { useI18n } from '../i18n';
import { formatHours } from '../lib/dates';
import { errorDetails, errorMessage, slotIssueMessage } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { useCan } from '../stores/auth';
import { resourceName } from '../stores/lookups';
import { confirmDialog } from '../lib/confirm';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { Checkbox, Field } from './ui';

export interface SlotDraft {
  resourceId: number | null;
  startDate: ISODate;
  endDate: ISODate;
  /** Ore suggerite (es. ore ancora non assegnate del task). */
  suggestedHours?: number | null;
}

interface SlotDialogProps {
  task: Task;
  resources: Resource[];
  slot?: Slot | null;
  draft?: SlotDraft;
  onClose: () => void;
  onSaved: (result: SlotWriteResult) => void;
  onDeleted?: (result: DeletedWithTask, slot: Slot) => void;
}

/**
 * Creazione/modifica di uno slot di assegnazione con anteprima live (POST /utils/check-conflicts):
 * giorni utili, capacità, errori bloccanti e avvisi. Le ore sono facoltative: vuote = intera capacità dello slot;
 * in modifica, se le ore non vengono toccate il backend le riscala in proporzione alle nuove date.
 */
export function SlotDialog({ task, resources, slot = null, draft, onClose, onSaved, onDeleted }: SlotDialogProps) {
  const { t, lang } = useI18n();
  const canPreview = useCan(SECTION.allocationSlots, 'read');
  const canDelete = useCan(SECTION.allocationSlots, 'delete');
  const [resourceId, setResourceId] = useState<number | null>(slot?.resource_id ?? draft?.resourceId ?? null);
  const [startDate, setStartDate] = useState(slot?.start_date ?? draft?.startDate ?? '');
  const [endDate, setEndDate] = useState(slot?.end_date ?? draft?.endDate ?? '');
  const initialHours = slot ? String(slot.allocated_hours) : draft?.suggestedHours ? String(draft.suggestedHours) : '';
  const [hours, setHours] = useState(initialHours);
  const hoursDirty = hours !== initialHours;
  const [loadPct, setLoadPct] = useState(String(slot?.load_pct ?? 100));
  const [overtime, setOvertime] = useState(String(slot?.overtime_hours_per_day ?? 0));
  const [allowSaturday, setAllowSaturday] = useState(slot?.allow_saturday ?? task.saturday_work);
  const [allowSunday, setAllowSunday] = useState(slot?.allow_sunday ?? task.sunday_work);
  const [allowHolidays, setAllowHolidays] = useState(slot?.allow_holidays ?? task.holiday_work);
  const [notes, setNotes] = useState(slot?.notes ?? '');
  const [preview, setPreview] = useState<SlotEvaluation | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // In modifica senza ore esplicite l'anteprima valuta la piena capacità: le ore verranno riscalate dal backend
  const sendHours = !slot || hoursDirty;
  const hoursValue = hours.trim() === '' ? null : Number(hours);
  const overtimeValue = Math.max(0, Number(overtime) || 0);
  const validRange = Boolean(resourceId && startDate && endDate && startDate <= endDate);

  useEffect(() => {
    if (!canPreview || !validRange) return;
    const timer = setTimeout(() => {
      slotsApi
        .checkConflicts({
          task_id: task.id,
          resource_id: resourceId,
          start_date: startDate,
          end_date: endDate,
          ...(sendHours && hoursValue ? { allocated_hours: hoursValue } : {}),
          load_pct: Number(loadPct) || 100,
          overtime_hours_per_day: overtimeValue,
          allow_saturday: allowSaturday,
          allow_sunday: allowSunday,
          allow_holidays: allowHolidays,
          ...(slot ? { exclude_slot_id: slot.id } : {}),
        })
        .then((result) => {
          setPreview(result);
          setPreviewError(null);
        })
        .catch((error: unknown) => {
          setPreview(null);
          setPreviewError(errorMessage(error));
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [canPreview, validRange, task.id, resourceId, startDate, endDate, sendHours, hoursValue, loadPct, overtimeValue, allowSaturday, allowSunday, allowHolidays, slot]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validRange || resourceId === null) return;
    setBusy(true);
    setSaveError(null);
    try {
      const common = {
        resource_id: resourceId,
        start_date: startDate,
        end_date: endDate,
        load_pct: Number(loadPct) || 100,
        overtime_hours_per_day: overtimeValue,
        allow_saturday: allowSaturday,
        allow_sunday: allowSunday,
        allow_holidays: allowHolidays,
        notes: notes.trim() || null,
      };
      let result: SlotWriteResult;
      if (slot) {
        result = await slotsApi.update(task.id, slot.id, hoursDirty && hoursValue ? { ...common, allocated_hours: hoursValue } : common);
      } else {
        // Ore non indicate = intera capacità dello slot (come la valutazione del backend senza allocated_hours)
        let allocated = hoursValue;
        if (!allocated) {
          const evaluation = preview ?? (await slotsApi.checkConflicts({ task_id: task.id, ...common, notes: undefined }));
          allocated = evaluation.capacity_hours;
        }
        if (!allocated || allocated <= 0) {
          setSaveError(t('slotIssue.NO_USABLE_DAYS'));
          return;
        }
        result = await slotsApi.create(task.id, { ...common, allocated_hours: allocated });
      }
      onSaved(result);
    } catch (error) {
      setSaveError([errorMessage(error), ...(errorDetails(error) ?? [])].join(' — '));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!slot || !onDeleted) return;
    if (!(await confirmDialog({ title: t('slots.delete'), message: t('slots.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    setBusy(true);
    try {
      onDeleted(await slotsApi.remove(task.id, slot.id), slot);
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={slot ? t('slots.edit') : t('slots.new')} onClose={onClose} busy={busy} size="lg">
      <form className="form form-grid" onSubmit={submit} data-testid="slot-dialog">
        <div className="span-2 slot-dialog-task">
          <strong>{task.name}</strong>
          <span className="text-muted text-small">
            {t('slots.taskSummary', {
              planned: formatHours(task.planned_hours, lang),
              allocated: formatHours(task.allocated_hours, lang),
              unallocated: formatHours(task.unallocated_hours, lang),
            })}
          </span>
        </div>
        <Field label={t('slots.resource')} className="span-2">
          <select key={resources.length} value={resourceId ?? ''} onChange={(e) => setResourceId(e.target.value ? Number(e.target.value) : null)} required name="slot-resource">
            <option value="">{t('slots.chooseResource')}</option>
            {resources.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceName(resource)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('common.startDate')}>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required name="slot-start" />
        </Field>
        <Field label={t('common.endDate')}>
          <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} required name="slot-end" />
        </Field>
        <Field label={t('slots.hours')} hint={slot ? t('slots.hoursEditHint') : t('slots.hoursHint')}>
          <input
            type="number"
            min={0.25}
            step={0.25}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder={preview ? t('slots.capacityPlaceholder', { hours: formatHours(preview.capacity_hours, lang) }) : ''}
            name="slot-hours"
          />
        </Field>
        <Field label={t('slots.loadPct')}>
          <input type="number" min={1} max={100} step={1} value={loadPct} onChange={(e) => setLoadPct(e.target.value)} required />
        </Field>
        <Field label={t('slots.overtime')} hint={t('slots.overtimeHint')} className="span-2">
          <input type="number" min={0} max={24} step={0.25} value={overtime} onChange={(e) => setOvertime(e.target.value)} name="slot-overtime" />
        </Field>
        <fieldset className="span-2 fieldset">
          <legend>{t('slots.exceptions')}</legend>
          <div className="checkbox-row">
            <Checkbox label={t('slots.allowSaturday')} checked={allowSaturday} onChange={setAllowSaturday} />
            <Checkbox label={t('slots.allowSunday')} checked={allowSunday} onChange={setAllowSunday} />
            <Checkbox label={t('slots.allowHolidays')} checked={allowHolidays} onChange={setAllowHolidays} />
          </div>
          <p className="field-hint">{t('slots.exceptionsHint')}</p>
        </fieldset>
        <Field label={t('common.notes')} className="span-2">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>

        <div className="span-2 slot-preview" aria-live="polite" data-testid="slot-preview">
          {!validRange && <p className="text-muted">{t('slots.previewIncomplete')}</p>}
          {validRange && previewError && <p className="text-danger">{previewError}</p>}
          {validRange && preview && (
            <>
              <p>
                {t('slots.previewSummary', {
                  days: preview.usable_days,
                  capacity: formatHours(preview.capacity_hours, lang),
                  hours: formatHours(sendHours && hoursValue ? hoursValue : preview.allocated_hours, lang),
                })}
                {slot && !hoursDirty && <span className="text-muted"> {t('slots.rescaleNote')}</span>}
              </p>
              {preview.overtime_hours > 0 && (
                <p className="text-small" data-testid="slot-preview-overtime">
                  {t('slots.previewOvertime', {
                    normal: formatHours(preview.normal_capacity_hours, lang),
                    overtime: formatHours(preview.overtime_hours, lang),
                    capacity: formatHours(preview.capacity_hours, lang),
                  })}
                </p>
              )}
              {preview.errors.map((issue) => (
                <p key={issue.code} className="issue issue-error">
                  <Icon name="alert" size={14} /> {slotIssueMessage(issue)}
                </p>
              ))}
              {preview.warnings.map((issue) => (
                <p key={issue.code} className="issue issue-warning">
                  <Icon name="alert" size={14} /> {slotIssueMessage(issue)}
                </p>
              ))}
              {preview.errors.length === 0 && preview.warnings.length === 0 && (
                <p className="issue issue-ok">
                  <Icon name="check" size={14} /> {t('slots.noConflicts')}
                </p>
              )}
            </>
          )}
        </div>
        {saveError && (
          <p className="span-2 banner banner-error" role="alert" data-testid="slot-error">
            {saveError}
          </p>
        )}

        <div className="form-actions span-2">
          {slot && onDeleted && canDelete && (
            <button type="button" className="btn btn-danger-ghost push-left" onClick={() => void remove()} disabled={busy}>
              <Icon name="trash" /> {t('common.delete')}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !validRange}>
            {slot ? t('common.save') : t('slots.assign')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
