import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { versionLabel } from '../lib/updates';
import { useUpdateNotice } from '../stores/system';
import { Icon } from './Icon';

/** Banner discreto per chi puo' leggere le impostazioni: nuova versione disponibile (chiudibile per versione). */
export function UpdateBanner() {
  const { t } = useI18n();
  const { info, visible, dismiss } = useUpdateNotice();
  if (!visible || !info?.latest) return null;
  return (
    <div className="banner banner-info update-banner" role="status" data-testid="update-banner">
      <Icon name="download" />
      <span>{t('update.banner', { version: versionLabel(info.latest.version) })}</span>
      <Link to="/admin/settings#updates" className="btn btn-sm" data-testid="update-banner-link">
        {t('update.bannerLink')}
      </Link>
      <button type="button" className="btn-icon" onClick={dismiss} aria-label={t('update.bannerDismiss')} title={t('update.bannerDismiss')}>
        <Icon name="x" />
      </button>
    </div>
  );
}
