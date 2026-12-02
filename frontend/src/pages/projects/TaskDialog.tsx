import { useState, type FormEvent } from 'react';
import { clientsApi, plantsApi, projectsApi, tasksApi } from '../../api/endpoints';
import {
  LOCATION_TYPES,
  TASK_STATUSES,
  type LocationType,
  type Milestone,
  type Project,
  type Revision,
  type Task,
  type TaskStatus,
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { Checkbox, Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { formatAddress } from '../../lib/format';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';
import { UserSelect } from './ProjectDialog';

interface TaskDialogProps {
  project: Project;
  task: Task | null;
  revisions: Revision[];
  milestones: Milestone[];
  tasks: Task[];
  defaultRevisionId?: number | null;
  onClose: () => void;
  onSaved: (task: Task) => void;
}

const toNumber = (value: string) => (value ? Number(value) : null);

/** Form completo del task (specifica, sezioni 6 e 7): date facoltative, fascia oraria, luogo, owner, stato, ore, eccezioni. */
export function TaskDialog({ project, task, revisions, milestones, tasks, defaultRevisionId = null, onClose, onSaved }: TaskDialogProps) {
  const { t } = useI18n();
  const canReadClients = useCan(SECTION.clients);
  const canReadPlants = useCan(SECTION.plants);
  const [form, setForm] = useState({
    name: task?.name ?? '',
    description: task?.description ?? '',
    revision_id: task ? task.revision_id : defaultRevisionId,
    task_owner_id: task?.task_owner_id ?? null,
    status: (task?.status ?? 'open') as TaskStatus,
    planned_hours: task ? String(task.planned_hours) : '',
    start_date: task?.start_date ?? '',
    due_date: task?.due_date ?? '',
    time_slot_start: task?.time_slot_start ?? '',
    time_slot_end: task?.time_slot_end ?? '',
    location_type: (task?.location_type ?? 'sede') as LocationType,
    address_id: task?.address_id ?? null,
    plant_id: task?.plant_id ?? null,
    flexible_date: task?.flexible_date ?? false,
    saturday_work: task?.saturday_work ?? false,
    sunday_work: task?.sunday_work ?? false,
    holiday_work: task?.holiday_work ?? false,
    linked_milestone_id: task?.linked_milestone_id ?? null,
    start_linked_to: task?.start_linked_to ?? null,
    end_linked_to: task?.end_linked_to ?? null,
    annotation: task?.annotation ?? '',
    notes: task?.notes ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  // Indirizzi selezionabili: solo quelli del cliente del progetto
  const addresses = useAsync(
    () => (project.client_id !== null && canReadClients ? clientsApi.addresses(project.client_id) : Promise.resolve([])),
    [project.client_id, canReadClients],
  );
  const plants = useAsync(() => (canReadPlants ? plantsApi.list() : Promise.resolve([])), [canReadPlants]);
  const plantOptions = (plants.data ?? []).filter((plant) =>
    form.location_type === 'sede' ? plant.type === 'sede_aziendale' : plant.type === 'cliente' && plant.client_id === project.client_id,
  );

  const changeLocation = (location: LocationType) =>
    setForm((current) => ({
      ...current,
      location_type: location,
      address_id: location === 'cliente' ? current.address_id : null,
      plant_id: null,
    }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const body = {
      name: form.name,
      description: form.description || null,
      revision_id: form.revision_id,
      task_owner_id: form.task_owner_id,
      status: form.status,
      planned_hours: form.planned_hours ? Number(form.planned_hours) : 0,
      start_date: form.start_date || null,
      due_date: form.due_date || null,
      time_slot_start: form.time_slot_start || null,
      time_slot_end: form.time_slot_end || null,
      location_type: form.location_type,
      address_id: form.location_type === 'cliente' ? form.address_id : null,
      plant_id: form.location_type === 'remoto' ? null : form.plant_id,
      flexible_date: form.flexible_date,
      saturday_work: form.saturday_work,
      sunday_work: form.sunday_work,
      holiday_work: form.holiday_work,
      linked_milestone_id: form.linked_milestone_id,
      start_linked_to: form.start_linked_to,
      end_linked_to: form.end_linked_to,
      annotation: form.annotation.trim() || null,
      notes: form.notes || null,
    };
    try {
      const saved = task ? await tasksApi.update(task.id, body) : await projectsApi.createTask(project.id, body);
      toast.success(task ? t('common.saved') : t('tasks.created'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  const otherTasks = tasks.filter((item) => item.id !== task?.id);

  return (
    <Modal title={task ? t('tasks.edit') : t('tasks.new')} onClose={onClose} busy={busy} size="lg">
      <form className="form form-grid" onSubmit={submit}>
        <Field label={t('common.name')} className="span-2">
          <input value={form.name} onChange={(e) => set('name', e.target.value)} required maxLength={200} name="task-name" />
        </Field>
        <Field label={t('tasks.revision')}>
          <select value={form.revision_id ?? ''} onChange={(e) => set('revision_id', toNumber(e.target.value))}>
            <option value="">{t('tasks.noRevision')}</option>
            {revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                {revision.code}
                {revision.title ? ` – ${revision.title}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('common.status')}>
          <select value={form.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`taskStatus.${status}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('tasks.plannedHours')} hint={t('tasks.plannedHoursHint')}>
          <input type="number" min={0} step={0.25} value={form.planned_hours} onChange={(e) => set('planned_hours', e.target.value)} name="planned-hours" />
        </Field>
        <Field label={t('tasks.owner')}>
          <UserSelect value={form.task_owner_id} onChange={(id) => set('task_owner_id', id)} />
        </Field>
        <Field label={t('common.startDate')} hint={t('tasks.datesOptional')}>
          <input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
        </Field>
        <Field label={t('tasks.dueDate')}>
          <input type="date" value={form.due_date} min={form.start_date || undefined} onChange={(e) => set('due_date', e.target.value)} />
        </Field>
        <Field label={t('tasks.timeSlotStart')}>
          <input type="time" value={form.time_slot_start} onChange={(e) => set('time_slot_start', e.target.value)} />
        </Field>
        <Field label={t('tasks.timeSlotEnd')}>
          <input type="time" value={form.time_slot_end} onChange={(e) => set('time_slot_end', e.target.value)} />
        </Field>
        <Field label={t('tasks.location')}>
          <select value={form.location_type} onChange={(e) => changeLocation(e.target.value as LocationType)}>
            {LOCATION_TYPES.map((location) => (
              <option key={location} value={location}>
                {t(`location.${location}`)}
              </option>
            ))}
          </select>
        </Field>
        {form.location_type === 'cliente' ? (
          <Field
            label={t('tasks.address')}
            hint={project.client_id === null ? t('tasks.addressNoClient') : t('tasks.addressHint')}
          >
            <select
              key={addresses.data?.length ?? 0}
              value={form.address_id ?? ''}
              disabled={project.client_id === null}
              onChange={(e) => set('address_id', toNumber(e.target.value))}
            >
              <option value="">{t('common.none')}</option>
              {(addresses.data ?? []).map((address) => (
                <option key={address.id} value={address.id}>
                  {address.label ? `${address.label} – ` : ''}
                  {formatAddress(address)}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <div className="field-spacer" />
        )}
        {form.location_type !== 'remoto' && canReadPlants && (
          <Field label={t('tasks.plant')}>
            <select key={plantOptions.length} value={form.plant_id ?? ''} onChange={(e) => set('plant_id', toNumber(e.target.value))}>
              <option value="">{t('common.none')}</option>
              {plantOptions.map((plant) => (
                <option key={plant.id} value={plant.id}>
                  {plant.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <fieldset className="span-2 fieldset">
          <legend>{t('tasks.workExceptions')}</legend>
          <div className="checkbox-row">
            <Checkbox label={t('tasks.saturdayWork')} checked={form.saturday_work} onChange={(v) => set('saturday_work', v)} />
            <Checkbox label={t('tasks.sundayWork')} checked={form.sunday_work} onChange={(v) => set('sunday_work', v)} />
            <Checkbox label={t('tasks.holidayWork')} checked={form.holiday_work} onChange={(v) => set('holiday_work', v)} />
            <Checkbox label={t('tasks.flexibleDate')} checked={form.flexible_date} onChange={(v) => set('flexible_date', v)} />
          </div>
          <p className="field-hint">{t('tasks.workExceptionsHint')}</p>
        </fieldset>
        <Field label={t('tasks.milestone')}>
          <select value={form.linked_milestone_id ?? ''} onChange={(e) => set('linked_milestone_id', toNumber(e.target.value))}>
            <option value="">{t('common.none')}</option>
            {milestones.map((milestone) => (
              <option key={milestone.id} value={milestone.id}>
                {milestone.name} ({milestone.date})
              </option>
            ))}
          </select>
        </Field>
        <div className="field-spacer" />
        <Field label={t('tasks.startLinkedTo')}>
          <select value={form.start_linked_to ?? ''} onChange={(e) => set('start_linked_to', toNumber(e.target.value))}>
            <option value="">{t('common.none')}</option>
            {otherTasks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('tasks.endLinkedTo')}>
          <select value={form.end_linked_to ?? ''} onChange={(e) => set('end_linked_to', toNumber(e.target.value))}>
            <option value="">{t('common.none')}</option>
            {otherTasks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('common.description')} className="span-2" hint={t('common.markdownHint')}>
          <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} />
        </Field>
        <Field label={t('tasks.annotation')} className="span-2">
          <input value={form.annotation} onChange={(e) => set('annotation', e.target.value)} />
        </Field>
        <Field label={t('common.notes')} className="span-2" hint={t('common.markdownHint')}>
          <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3} />
        </Field>
        <div className="form-actions span-2">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {task ? t('common.save') : t('common.create')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
