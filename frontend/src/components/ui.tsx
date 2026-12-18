import { cloneElement, isValidElement, useId, type ReactNode } from 'react';
import type { ProjectStatus, TaskStatus } from '../api/types';
import { useI18n } from '../i18n';
import { errorMessage } from '../lib/errors';
import type { DeadlineStatus } from '../lib/progress';
import { Icon } from './Icon';

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty-state">{children}</div>;
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="error-state" role="alert">
      <Icon name="alert" />
      <span>{errorMessage(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

/** Contenuto asincrono: spinner, errore con riprova oppure il contenuto. */
export function AsyncContent<T>({
  state,
  children,
}: {
  state: { data: T | undefined; error: unknown; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return <Loading />;
  return <>{children(state.data)}</>;
}

/**
 * Campo con etichetta associata (htmlFor/id) e suggerimento collegato via aria-describedby:
 * il testo del suggerimento non entra nel nome accessibile del controllo.
 */
export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const generatedId = useId();
  const hintId = `${generatedId}-hint`;
  let controlId = generatedId;
  let control = children;
  if (isValidElement<{ id?: string; 'aria-describedby'?: string }>(children)) {
    controlId = children.props.id ?? generatedId;
    control = cloneElement(children, { id: controlId, 'aria-describedby': hint ? hintId : undefined });
  }
  return (
    <div className={className ? `field ${className}` : 'field'}>
      <label className="field-label" htmlFor={controlId}>
        {label}
      </label>
      {control}
      {hint && (
        <span className="field-hint" id={hintId}>
          {hint}
        </span>
      )}
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled} />
      <span>{label}</span>
    </label>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useI18n();
  return <span className={`badge badge-task-${status}`}>{t(`taskStatus.${status}`)}</span>;
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useI18n();
  return (
    <span className={`badge badge-project-${status}`}>
      {status === 'closed' && <Icon name="lock" size={12} />} {t(`projectStatus.${status}`)}
    </span>
  );
}

export function DeadlineBadge({ status }: { status: DeadlineStatus }) {
  const { t } = useI18n();
  if (status === 'closed') return null;
  return (
    <span className={`badge badge-deadline-${status}`} title={t('deadline.ruleHint')}>
      {t(`deadline.${status}`)}
    </span>
  );
}

export function ColorDot({ color, label }: { color: string | null | undefined; label?: string }) {
  return (
    <span
      className="color-dot"
      style={{ background: color || 'var(--color-muted)' }}
      aria-hidden={label ? undefined : true}
      title={label}
    />
  );
}

/** Banner per progetti chiusi: i contenuti sono in sola lettura. */
export function ClosedBanner({ action, message }: { action?: ReactNode; message?: string }) {
  const { t } = useI18n();
  return (
    <div className="banner banner-closed" role="status">
      <Icon name="lock" />
      <span>{message ?? t('project.closedBanner')}</span>
      {action}
    </div>
  );
}

export function AccessDenied() {
  const { t } = useI18n();
  return (
    <div className="empty-state" role="alert">
      <Icon name="shield" size={32} />
      <h2>{t('error.accessDeniedTitle')}</h2>
      <p>{t('error.FORBIDDEN')}</p>
    </div>
  );
}
