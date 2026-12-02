import { useI18n } from '../i18n';
import { useToastStore } from '../stores/toast';
import { Icon } from './Icon';

const ICONS = { success: 'check', error: 'alert', warning: 'alert', info: 'bell' } as const;

export function Toasts() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  const { t } = useI18n();
  return (
    <div className="toasts" aria-live="polite" aria-relevant="additions">
      {toasts.map((item) => (
        <div key={item.id} className={`toast toast-${item.kind}`} role={item.kind === 'error' ? 'alert' : 'status'}>
          <Icon name={ICONS[item.kind]} />
          <div className="toast-body">
            <p>{item.message}</p>
            {item.details && item.details.length > 0 && (
              <ul>
                {item.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="btn-icon" onClick={() => dismiss(item.id)} aria-label={t('common.close')}>
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
