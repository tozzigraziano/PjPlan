import { useId, useState, type FormEvent } from 'react';
import { projectsApi } from '../../api/endpoints';
import type { Project } from '../../api/types';
import { Modal } from '../../components/Modal';
import { Checkbox, Field } from '../../components/ui';
import { useI18n } from '../../i18n';
import { isApiError, notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';

interface CopyProjectDialogProps {
  project: Project;
  onClose: () => void;
  onCopied: (copy: Project) => void;
}

/** Copia di un progetto: nome (precompilato), nuovo codice e codice cliente; le assegnazioni (slot) sono facoltative. */
export function CopyProjectDialog({ project, onClose, onCopied }: CopyProjectDialogProps) {
  const { t } = useI18n();
  const canCopySlots = useCan(SECTION.allocationSlots, 'create');
  const codeFieldId = useId();
  const [name, setName] = useState(`${project.name} (${t('projects.copySuffix')})`);
  const [code, setCode] = useState('');
  const [clientCode, setClientCode] = useState('');
  const [includeSlots, setIncludeSlots] = useState(false);
  const [codeTaken, setCodeTaken] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const copy = await projectsApi.copy(project.id, {
        name,
        code: code.trim() || null,
        client_code: clientCode.trim() || null,
        include_slots: canCopySlots && includeSlots,
      });
      toast.success(t('projects.copied'));
      onCopied(copy);
    } catch (error) {
      if (isApiError(error, 'PROJECT_CODE_EXISTS')) {
        setCodeTaken(true);
        document.getElementById(codeFieldId)?.focus();
      } else notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('projects.copyOf', { name: project.name })} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <p className="text-muted text-small">{t('projects.copyHint')}</p>
        <Field label={t('projects.copyName')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} data-testid="copy-name" data-autofocus />
        </Field>
        <Field label={t('projects.code')} hint={codeTaken ? t('projects.codeExists') : t('projects.copyCodeHint')}>
          <input
            id={codeFieldId}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setCodeTaken(false);
            }}
            maxLength={50}
            aria-invalid={codeTaken}
            data-testid="copy-code"
          />
        </Field>
        <Field label={t('projects.clientCode')}>
          <input value={clientCode} onChange={(e) => setClientCode(e.target.value)} maxLength={100} data-testid="copy-client-code" />
        </Field>
        {canCopySlots && (
          <div>
            <Checkbox label={t('projects.copyIncludeSlots')} checked={includeSlots} onChange={setIncludeSlots} />
            <span className="field-hint">{t('projects.copyIncludeSlotsHint')}</span>
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy} data-testid="copy-confirm">
            {t('projects.copyConfirm')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
