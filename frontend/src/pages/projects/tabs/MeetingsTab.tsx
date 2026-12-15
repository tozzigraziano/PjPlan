import { useState, type FormEvent } from 'react';
import { meetingsApi } from '../../../api/endpoints';
import type { Meeting } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Markdown } from '../../../components/Markdown';
import { MarkdownTextarea } from '../../../components/MarkdownTextarea';
import { Modal } from '../../../components/Modal';
import { AsyncContent, Checkbox, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { confirmDialog } from '../../../lib/confirm';
import { addDays, formatDate, todayISO } from '../../../lib/dates';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useCan } from '../../../stores/auth';
import { resourceName, useLookup } from '../../../stores/lookups';
import { toast } from '../../../stores/toast';
import { textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';

// 2024-01-07 è una domenica: day_of_week 0 = domenica ... 6 = sabato (come nel backend)
const weekdayName = (day: number, lang: string): string => formatDate(addDays('2024-01-07', day), lang, { weekday: 'long' });

function MeetingDialog({
  projectId,
  meeting,
  onClose,
  onSaved,
  onFail,
}: {
  projectId: number;
  meeting: Meeting | null;
  onClose: () => void;
  onSaved: (meeting: Meeting) => void;
  onFail: (error: unknown) => void;
}) {
  const { t, lang } = useI18n();
  const resources = (useLookup('resources') ?? []).filter((resource) => !resource.hidden || meeting?.resource_ids.includes(resource.id));
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [date, setDate] = useState(meeting?.date ?? todayISO());
  const [start, setStart] = useState(meeting?.start_time ?? '');
  const [end, setEnd] = useState(meeting?.end_time ?? '');
  const [recurrent, setRecurrent] = useState(meeting?.recurrent ?? false);
  const [weekday, setWeekday] = useState(meeting?.day_of_week != null ? String(meeting.day_of_week) : '');
  const [participants, setParticipants] = useState<number[]>(meeting?.resource_ids ?? []);
  const [agenda, setAgenda] = useState(meeting?.agenda ?? '');
  const [minutes, setMinutes] = useState(meeting?.minutes ?? '');
  const [notes, setNotes] = useState(meeting?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: title.trim(),
        date,
        start_time: start || null,
        end_time: end || null,
        recurrent,
        day_of_week: recurrent && weekday !== '' ? Number(weekday) : null,
        resource_ids: participants,
        agenda: textOrNull(agenda),
        minutes: textOrNull(minutes),
        notes: textOrNull(notes),
      };
      const saved = meeting ? await meetingsApi.update(meeting.id, body) : await meetingsApi.create({ ...body, project_id: projectId });
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={meeting ? t('meetings.edit') : t('meetings.new')} onClose={onClose} busy={busy} size="lg">
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <Field label={t('meetings.titleLabel')} className="span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </Field>
          <Field label={t('common.date')}>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <div className="field-pair">
            <Field label={t('meetings.startTime')}>
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('meetings.endTime')}>
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          <Checkbox label={t('meetings.recurrent')} checked={recurrent} onChange={setRecurrent} />
          {recurrent && (
            <Field label={t('meetings.dayOfWeek')}>
              <select value={weekday} onChange={(e) => setWeekday(e.target.value)}>
                <option value="">{t('common.none')}</option>
                {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                  <option key={day} value={day}>
                    {weekdayName(day, lang)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <fieldset className="fieldset span-2">
            <legend>{t('meetings.participants')}</legend>
            {resources.length === 0 ? (
              <p className="text-muted text-small">{t('meetings.noResources')}</p>
            ) : (
              <div className="checkbox-row">
                {resources.map((resource) => (
                  <Checkbox
                    key={resource.id}
                    label={resourceName(resource)}
                    checked={participants.includes(resource.id)}
                    onChange={(on) => setParticipants((current) => (on ? [...current, resource.id] : current.filter((id) => id !== resource.id)))}
                  />
                ))}
              </div>
            )}
          </fieldset>
          <Field label={t('meetings.agenda')} className="span-2">
            <textarea value={agenda} onChange={(e) => setAgenda(e.target.value)} rows={3} maxLength={20000} />
          </Field>
          <Field label={t('meetings.minutes')} className="span-2" hint={t('common.markdownHint')}>
            <MarkdownTextarea value={minutes} onValueChange={setMinutes} rows={7} maxLength={100000} />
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

/** Minute e riunioni del progetto (partecipanti = risorse, verbale in Markdown). */
export function MeetingsTab({ project, open, onFail }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const canCreate = useCan(SECTION.meetings, 'create') && open;
  const canUpdate = useCan(SECTION.meetings, 'update') && open;
  const canDelete = useCan(SECTION.meetings, 'delete') && open;
  const resources = useLookup('resources') ?? [];
  const state = useAsync(() => meetingsApi.list(project.id), [project.id]);
  const [dialog, setDialog] = useState<Meeting | 'new' | null>(null);

  const remove = async (meeting: Meeting) => {
    if (!(await confirmDialog({ title: t('meetings.delete'), message: t('common.deleteConfirm', { name: meeting.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await meetingsApi.remove(meeting.id);
      state.setData((list) => list?.filter((entry) => entry.id !== meeting.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid="tab-meetings">
      <div className="panel-header">
        <h2>{t('meetings.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog('new')} data-testid="meeting-new">
            <Icon name="plus" /> {t('meetings.new')}
          </button>
        )}
      </div>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('meetings.empty')}</EmptyState>
          ) : (
            <ul className="record-list">
              {list.map((meeting) => (
                <li key={meeting.id} className="record" data-testid={`meeting-${meeting.id}`}>
                  <div className="record-head">
                    <strong>{meeting.title}</strong>
                    <span className="text-muted text-small">
                      {formatDate(meeting.date, lang)}
                      {meeting.start_time && ` · ${meeting.start_time}${meeting.end_time ? `–${meeting.end_time}` : ''}`}
                      {meeting.recurrent && ` · ${t('meetings.recurrent')}${meeting.day_of_week != null ? ` (${weekdayName(meeting.day_of_week, lang)})` : ''}`}
                    </span>
                    <span className="push-left">
                      <EditDeleteButtons name={meeting.title} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setDialog(meeting)} onDelete={() => void remove(meeting)} />
                    </span>
                  </div>
                  <p className="text-small">
                    <strong>{t('meetings.participants')}:</strong>{' '}
                    {meeting.resource_ids.length > 0 ? meeting.resource_ids.map((id) => resourceName(resources.find((r) => r.id === id))).join(', ') : '—'}
                  </p>
                  {meeting.agenda && (
                    <>
                      <h3>{t('meetings.agenda')}</h3>
                      <p className="pre-wrap">{meeting.agenda}</p>
                    </>
                  )}
                  {meeting.minutes && (
                    <>
                      <h3>{t('meetings.minutes')}</h3>
                      <Markdown source={meeting.minutes} />
                    </>
                  )}
                  {meeting.notes && <p className="text-muted text-small pre-wrap">{meeting.notes}</p>}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {dialog && (
        <MeetingDialog
          projectId={project.id}
          meeting={dialog === 'new' ? null : dialog}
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
