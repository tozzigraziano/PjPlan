import { useState, type FormEvent } from 'react';
import { holidaysApi, plantsApi, settingsApi, templatesApi } from '../api/endpoints';
import type { LocalHoliday, Template } from '../api/types';
import { confirmDialog } from '../lib/confirm';
import { Icon } from '../components/Icon';
import { useBreadcrumbs } from '../lib/breadcrumbs';
import { Modal } from '../components/Modal';
import { AsyncContent, EmptyState, Field, PageHeader } from '../components/ui';
import { useI18n } from '../i18n';
import { formatDate, formatHours } from '../lib/dates';
import { notifyError } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { useAsync } from '../lib/useAsync';
import { useCan } from '../stores/auth';
import { toast } from '../stores/toast';

function LocalHolidayDialog({ holiday, onClose, onSaved }: { holiday: LocalHoliday | null; onClose: () => void; onSaved: (h: LocalHoliday) => void }) {
  const { t } = useI18n();
  const canReadPlants = useCan(SECTION.plants);
  const plants = useAsync(() => (canReadPlants ? plantsApi.list() : Promise.resolve([])), [canReadPlants]);
  const [form, setForm] = useState({
    date: holiday?.date ?? '',
    name: holiday?.name ?? '',
    country_code: holiday?.country_code ?? '',
    plant_id: holiday?.plant_id ?? null as number | null,
  });
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { date: form.date, name: form.name, country_code: form.country_code.trim().toUpperCase() || null, plant_id: form.plant_id };
      const saved = holiday ? await holidaysApi.updateLocal(holiday.id, body) : await holidaysApi.createLocal(body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={holiday ? t('holidays.edit') : t('holidays.new')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('common.date')}>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
        </Field>
        <Field label={t('common.name')}>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={200} />
        </Field>
        <Field label={t('holidays.country')} hint={t('holidays.countryHint')}>
          <input value={form.country_code} onChange={(e) => setForm({ ...form, country_code: e.target.value })} maxLength={2} pattern="[A-Za-z]{2}" />
        </Field>
        {canReadPlants && (
          <Field label={t('holidays.plant')} hint={t('holidays.plantHint')}>
            <select key={plants.data?.length ?? 0} value={form.plant_id ?? ''} onChange={(e) => setForm({ ...form, plant_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t('holidays.allPlants')}</option>
              {(plants.data ?? []).map((plant) => (
                <option key={plant.id} value={plant.id}>
                  {plant.name}
                </option>
              ))}
            </select>
          </Field>
        )}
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

/** Paese delle festività di default (impostazione `default_country`): modificabile solo con il permesso `settings`. */
function DefaultCountryPanel({ onChanged }: { onChanged: () => void }) {
  const { t } = useI18n();
  const canUpdate = useCan(SECTION.settings, 'update');
  const setting = useAsync(() => settingsApi.getDefaultCountry(), []);
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = setting.data?.value ?? '';
  const draft = value ?? current;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = await settingsApi.setDefaultCountry(draft.trim().toUpperCase());
      setting.setData(saved);
      setValue(null);
      toast.success(t('common.saved'));
      onChanged();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="inline-form" onSubmit={save} data-testid="default-country">
      <Field label={t('holidays.defaultCountryLabel')} hint={setting.data?.is_default ? t('holidays.defaultCountryFromEnv') : t('holidays.defaultCountryHint')}>
        <input value={draft} onChange={(e) => setValue(e.target.value.slice(0, 2).toUpperCase())} maxLength={2} pattern="[A-Za-z]{2}" size={4} disabled={!canUpdate || setting.data === undefined} required />
      </Field>
      {canUpdate && (
        <button type="submit" className="btn btn-sm" disabled={busy || draft.length !== 2 || draft === current}>
          {t('common.save')}
        </button>
      )}
    </form>
  );
}

/** Festività nazionali (calcolate dal backend, sola lettura) e festività aziendali/locali (CRUD). */
export function HolidaysPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.holidays') }]);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [country, setCountry] = useState('');
  const national = useAsync(() => holidaysApi.national(year, country.length === 2 ? country.toUpperCase() : undefined), [year, country.length === 2 ? country : '']);
  const local = useAsync(() => holidaysApi.local({ year }), [year]);
  const canCreate = useCan(SECTION.holidays, 'create');
  const canUpdate = useCan(SECTION.holidays, 'update');
  const canDelete = useCan(SECTION.holidays, 'delete');
  const [editing, setEditing] = useState<LocalHoliday | 'new' | null>(null);

  const remove = async (holiday: LocalHoliday) => {
    if (!(await confirmDialog({ title: t('holidays.delete'), message: t('common.deleteConfirm', { name: holiday.name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await holidaysApi.removeLocal(holiday.id);
      local.setData((list) => list?.filter((item) => item.id !== holiday.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section>
      <PageHeader
        title={t('nav.holidays')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Icon name="plus" /> {t('holidays.new')}
            </button>
          )
        }
      />
      <div className="toolbar">
        <div className="date-nav">
          <button type="button" className="btn btn-sm" onClick={() => setYear(year - 1)} aria-label={t('holidays.previousYear')}>
            <Icon name="chevron-left" />
          </button>
          <strong className="range-label">{year}</strong>
          <button type="button" className="btn btn-sm" onClick={() => setYear(year + 1)} aria-label={t('holidays.nextYear')}>
            <Icon name="chevron-right" />
          </button>
        </div>
        <label className="inline-field">
          <span>{t('holidays.country')}</span>
          <input value={country} onChange={(e) => setCountry(e.target.value.slice(0, 2))} placeholder={t('holidays.defaultCountry')} size={10} />
        </label>
      </div>
      <DefaultCountryPanel onChanged={() => void national.reload()} />
      <div className="detail-grid">
        <div className="panel">
          <h2>{t('holidays.national', { country: national.data?.country ?? '' })}</h2>
          <p className="text-muted text-small">{t('holidays.nationalHint')}</p>
          <AsyncContent state={national}>
            {(data) => (
              <ul className="simple-list">
                {data.holidays.map((holiday) => (
                  <li key={holiday.date}>
                    <span>{formatDate(holiday.date, lang, { weekday: 'short', day: 'numeric', month: 'long' })}</span>
                    <strong>{holiday.name}</strong>
                  </li>
                ))}
              </ul>
            )}
          </AsyncContent>
        </div>
        <div className="panel">
          <h2>{t('holidays.local')}</h2>
          <AsyncContent state={local}>
            {(list) =>
              list.length === 0 ? (
                <EmptyState>{t('holidays.emptyLocal')}</EmptyState>
              ) : (
                <ul className="simple-list">
                  {list.map((holiday) => (
                    <li key={holiday.id}>
                      <div>
                        <strong>{holiday.name}</strong>
                        <p className="text-muted text-small">
                          {formatDate(holiday.date, lang)}
                          {holiday.country_code ? ` · ${holiday.country_code}` : ''}
                          {holiday.plant_id ? ` · ${t('holidays.plant')} #${holiday.plant_id}` : ''}
                        </p>
                      </div>
                      <div className="row-actions">
                        {canUpdate && (
                          <button type="button" className="btn btn-sm" onClick={() => setEditing(holiday)} aria-label={`${t('common.edit')} ${holiday.name}`}>
                            <Icon name="edit" />
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(holiday)} aria-label={`${t('common.delete')} ${holiday.name}`}>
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
      </div>
      {editing && (
        <LocalHolidayDialog
          holiday={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            local.setData((list) => {
              const current = list ?? [];
              const next = current.some((item) => item.id === saved.id) ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
              return next.filter((item) => item.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
            });
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function TemplateDialog({ template, onClose, onSaved }: { template: Template; onClose: () => void; onSaved: (t: Template) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      onSaved(await templatesApi.update(template.id, { name, description: description.trim() || null }));
      toast.success(t('common.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t('templates.edit')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('common.description')}>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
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

/** Template riutilizzabili: si creano da un progetto ("Salva come template") e si applicano creando un nuovo progetto. */
export function TemplatesPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.templates') }]);
  const state = useAsync(() => templatesApi.list(), []);
  const canUpdate = useCan(SECTION.templates, 'update');
  const canDelete = useCan(SECTION.templates, 'delete');
  const [editing, setEditing] = useState<Template | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const remove = async (template: Template) => {
    if (!(await confirmDialog({ title: t('templates.delete'), message: t('common.deleteConfirm', { name: template.name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await templatesApi.remove(template.id);
      state.setData((list) => list?.filter((item) => item.id !== template.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section>
      <PageHeader title={t('nav.templates')} subtitle={t('templates.subtitle')} />
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('templates.empty')}</EmptyState>
          ) : (
            <ul className="card-list">
              {list.map((template) => (
                <li key={template.id} className="card">
                  <div className="panel-header">
                    <div>
                      <strong className="card-title">{template.name}</strong>
                      <p className="text-muted text-small">{t('templates.summary', { tasks: template.tasks.length, milestones: template.milestones.length })}</p>
                    </div>
                    <div className="row-actions">
                      <button type="button" className="btn btn-sm" aria-expanded={expanded === template.id} onClick={() => setExpanded(expanded === template.id ? null : template.id)}>
                        {expanded === template.id ? t('common.hideDetails') : t('common.showDetails')}
                      </button>
                      {canUpdate && (
                        <button type="button" className="btn btn-sm" onClick={() => setEditing(template)} aria-label={`${t('common.edit')} ${template.name}`}>
                          <Icon name="edit" />
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(template)} aria-label={`${t('common.delete')} ${template.name}`}>
                          <Icon name="trash" />
                        </button>
                      )}
                    </div>
                  </div>
                  {template.description && <p>{template.description}</p>}
                  {expanded === template.id && (
                    <div className="detail-grid">
                      <div>
                        <h3>{t('tasks.title')}</h3>
                        <ul className="plain-list">
                          {template.tasks.map((task, index) => (
                            <li key={index}>
                              {task.name} · {formatHours(task.planned_hours ?? 0, lang)} h
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h3>{t('milestones.title')}</h3>
                        <ul className="plain-list">
                          {template.milestones.map((milestone, index) => (
                            <li key={index}>
                              {milestone.name} · {t('templates.offset', { days: milestone.offset_days ?? 0 })}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {editing && (
        <TemplateDialog
          template={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            state.setData((list) => list?.map((item) => (item.id === saved.id ? saved : item)));
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}
