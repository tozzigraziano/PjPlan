import type { ReactNode } from 'react';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../i18n';
import type { Project } from '../../../api/types';

/** Proprietà comuni delle sezioni di dettaglio del progetto (tab). */
export interface ProjectTabProps {
  project: Project;
  /** Progetto aperto: se false i contenuti sono in sola lettura. */
  open: boolean;
  /** Notifica un errore di scrittura; se il progetto è stato chiuso nel frattempo ricarica la pagina. */
  onFail: (error: unknown) => void;
}

export function EditDeleteButtons({
  name,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  name: string;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  if (!canEdit && !canDelete) return null;
  return (
    <div className="row-actions">
      {canEdit && (
        <button type="button" className="btn btn-sm" onClick={onEdit} aria-label={`${t('common.edit')} ${name}`}>
          <Icon name="edit" />
        </button>
      )}
      {canDelete && (
        <button type="button" className="btn btn-sm btn-danger-ghost" onClick={onDelete} aria-label={`${t('common.delete')} ${name}`}>
          <Icon name="trash" />
        </button>
      )}
    </div>
  );
}

export function FormActions({ busy, onCancel, extra }: { busy: boolean; onCancel: () => void; extra?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="form-actions">
      {extra}
      <button type="button" className="btn" onClick={onCancel} disabled={busy}>
        {t('common.cancel')}
      </button>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {t('common.save')}
      </button>
    </div>
  );
}
