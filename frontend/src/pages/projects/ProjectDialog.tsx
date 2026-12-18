import { useId, useState, type FormEvent } from 'react';
import { projectsApi, templatesApi } from '../../api/endpoints';
import type { Project, ProjectStatus, User } from '../../api/types';
import { MarkdownTextarea } from '../../components/MarkdownTextarea';
import { Modal } from '../../components/Modal';
import { Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { isApiError, notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';

/**
 * Select di un utente (responsabile progetto / task owner). Senza permesso di lettura utenti
 * si può scegliere solo tra nessuno, sé stessi e il valore attuale.
 */
export function UserSelect({
  value,
  onChange,
  id,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
  id?: string;
}) {
  const { t } = useI18n();
  const users = useLookup('users') ?? [];
  const me = useAuthStore((s) => s.user);
  const options: Pick<User, 'id' | 'email'>[] = users.filter((user) => user.is_active || user.id === value);
  if (me && !options.some((user) => user.id === me.id)) options.unshift(me);
  if (value !== null && !options.some((user) => user.id === value)) options.push({ id: value, email: `#${value}` });
  return (
    <select key={options.length} id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{t('common.none')}</option>
      {options.map((user) => (
        <option key={user.id} value={user.id}>
          {user.email}
          {user.id === me?.id ? ` (${t('users.you')})` : ''}
        </option>
      ))}
    </select>
  );
}

interface ProjectDialogProps {
  project: Project | null;
  defaultClientId?: number | null;
  /** Il progetto ha revisioni: lo stato deriva da esse e qui è in sola lettura. */
  statusFromRevisions?: boolean;
  onClose: () => void;
  onSaved: (project: Project) => void;
}

/** Creazione (da progetto vuoto o da template) e modifica di un progetto. */
export function ProjectDialog({ project, defaultClientId = null, statusFromRevisions = false, onClose, onSaved }: ProjectDialogProps) {
  const { t } = useI18n();
  const clients = useLookup('clients') ?? [];
  const canUseTemplates = useCan(SECTION.templates);
  const templates = useAsync(() => (!project && canUseTemplates ? templatesApi.list() : Promise.resolve([])), []);
  const [templateId, setTemplateId] = useState('');
  const codeFieldId = useId();
  const [form, setForm] = useState({
    name: project?.name ?? '',
    code: project?.code ?? '',
    client_code: project?.client_code ?? '',
    description: project?.description ?? '',
    client_id: project ? project.client_id : defaultClientId,
    project_manager_id: project?.project_manager_id ?? null,
    status: (project?.status ?? 'open') as ProjectStatus,
    notes: project?.notes ?? '',
    general_info: project?.general_info ?? '',
  });
  const [baseDate, setBaseDate] = useState('');
  const [codeTaken, setCodeTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    if (key === 'code') setCodeTaken(false);
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const body = {
      name: form.name,
      code: form.code.trim() || null,
      client_code: form.client_code.trim() || null,
      description: form.description.trim() || null,
      client_id: form.client_id,
      project_manager_id: form.project_manager_id,
      notes: form.notes || null,
      general_info: form.general_info || null,
      ...(project && form.status !== project.status ? { status: form.status } : {}),
    };
    try {
      let saved: Project;
      if (project) saved = await projectsApi.update(project.id, body);
      else if (templateId) saved = await templatesApi.apply(Number(templateId), { ...body, ...(baseDate ? { base_date: baseDate } : {}) });
      else saved = await projectsApi.create(body);
      toast.success(project ? t('common.saved') : t('projects.created'));
      onSaved(saved);
    } catch (error) {
      // Codice già usato: messaggio accanto al campo (niente toast) e focus sul codice
      if (isApiError(error, 'PROJECT_CODE_EXISTS')) {
        setCodeTaken(true);
        document.getElementById(codeFieldId)?.focus();
      } else notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  const selectedTemplate = templates.data?.find((template) => String(template.id) === templateId);

  return (
    <Modal title={project ? t('projects.edit') : t('projects.new')} onClose={onClose} busy={busy} size="lg">
      <form className="form form-grid" onSubmit={submit}>
        {!project && canUseTemplates && (
          <Field label={t('projects.startFrom')} className="span-2" hint={selectedTemplate ? t('templates.summary', { tasks: selectedTemplate.tasks.length, milestones: selectedTemplate.milestones.length }) : undefined}>
            <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">{t('projects.emptyProject')}</option>
              {(templates.data ?? []).map((template) => (
                <option key={template.id} value={template.id}>
                  {t('projects.fromTemplate', { name: template.name })}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!project && selectedTemplate && selectedTemplate.milestones.length > 0 && (
          <Field label={t('projects.templateBaseDate')} hint={t('projects.templateBaseDateHint')} className="span-2">
            <input type="date" value={baseDate} onChange={(e) => setBaseDate(e.target.value)} />
          </Field>
        )}
        <Field label={t('common.name')} className="span-2">
          <input value={form.name} onChange={(e) => set('name', e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('projects.code')} hint={codeTaken ? t('projects.codeExists') : t('projects.codeHint')}>
          <input id={codeFieldId} value={form.code} onChange={(e) => set('code', e.target.value)} maxLength={50} aria-invalid={codeTaken} data-testid="project-code" />
        </Field>
        <Field label={t('projects.clientCode')} hint={t('projects.clientCodeHint')}>
          <input value={form.client_code} onChange={(e) => set('client_code', e.target.value)} maxLength={100} data-testid="project-client-code" />
        </Field>
        <Field label={t('projects.client')}>
          <select key={clients.length} value={form.client_id ?? ''} onChange={(e) => set('client_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('projects.noClient')}</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
            {form.client_id !== null && !clients.some((client) => client.id === form.client_id) && (
              <option value={form.client_id}>#{form.client_id}</option>
            )}
          </select>
        </Field>
        <Field label={t('projects.manager')}>
          <UserSelect value={form.project_manager_id} onChange={(id) => set('project_manager_id', id)} />
        </Field>
        {project && (
          <Field label={t('common.status')} hint={statusFromRevisions ? t('projects.statusFromRevisions') : undefined}>
            <select value={form.status} onChange={(e) => set('status', e.target.value as ProjectStatus)} disabled={statusFromRevisions} name="project-status">
              <option value="open">{t('projectStatus.open')}</option>
              <option value="closed">{t('projectStatus.closed')}</option>
            </select>
          </Field>
        )}
        <Field label={t('common.description')} className="span-2">
          <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={2} />
        </Field>
        <Field label={t('projects.generalInfo')} className="span-2" hint={t('common.markdownHint')}>
          <MarkdownTextarea value={form.general_info} onValueChange={(value) => set('general_info', value)} rows={3} />
        </Field>
        <Field label={t('common.notes')} className="span-2">
          <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
        </Field>
        <div className="form-actions span-2">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {project ? t('common.save') : t('common.create')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
