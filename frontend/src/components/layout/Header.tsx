import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../api/endpoints';
import { setAccessToken } from '../../api/http';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { versionLabel } from '../../lib/updates';
import { useAuthStore } from '../../stores/auth';
import { useAppVersion } from '../../stores/system';
import { toast } from '../../stores/toast';
import { useUiStore } from '../../stores/ui';
import { Icon } from '../Icon';
import { BugReportDialog } from '../BugReportDialog';
import { Modal } from '../Modal';
import { NotificationBell } from '../NotificationBell';
import { Field } from '../ui';

function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = confirm.length > 0 && next !== confirm;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (mismatch) return;
    setBusy(true);
    try {
      const { access_token } = await authApi.changePassword(current, next);
      setAccessToken(access_token);
      toast.success(t('auth.passwordChanged'));
      onClose();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('auth.changePassword')} onClose={onClose} busy={busy} size="sm">
      <form onSubmit={submit} className="form">
        <Field label={t('auth.currentPassword')}>
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label={t('auth.newPassword')} hint={t('auth.passwordRule')}>
          <input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
        </Field>
        <Field label={t('auth.confirmPassword')}>
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch}
            required
          />
        </Field>
        {mismatch && <p className="form-error">{t('auth.passwordMismatch')}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || mismatch}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Header() {
  const { t, lang } = useI18n();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { theme, toggleTheme, setLang, sidebarOpen, setSidebarOpen } = useUiStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [reporting, setReporting] = useState(false);
  const version = useAppVersion();

  return (
    <header className="app-header">
      <button
        type="button"
        className="btn-icon hamburger"
        aria-label={sidebarOpen ? t('nav.closeMenu') : t('nav.openMenu')}
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        <Icon name={sidebarOpen ? 'x' : 'menu'} />
      </button>
      <Link className="brand" to="/">
        <img src="/favicon.svg" alt="" width={26} height={26} />
        <span>{t('app.name')}</span>
      </Link>
      {version && (
        <Link to="/whats-new" className="app-version" title={t('whatsNew.versionTitle')} data-testid="app-version">
          {versionLabel(version.version)}
        </Link>
      )}
      <div className="header-spacer" />
      <div className="header-actions">
        <div className="lang-switch" role="group" aria-label={t('header.language')}>
          {(['it', 'en'] as const).map((code) => (
            <button
              key={code}
              type="button"
              className={lang === code ? 'active' : undefined}
              aria-pressed={lang === code}
              onClick={() => setLang(code)}
              lang={code}
              title={code === 'it' ? 'Italiano' : 'English'}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme')}
          title={theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme')}
          data-testid="theme-toggle"
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        {/* Segnalazione di un bug da qualsiasi pagina (disponibile a ogni utente autenticato) */}
        <button
          type="button"
          className="btn-icon"
          onClick={() => setReporting(true)}
          aria-label={t('bugReport.open')}
          title={t('bugReport.open')}
          aria-haspopup="dialog"
          data-testid="bug-report-button"
        >
          <Icon name="bug" />
        </button>
        {/* Collegamento alla guida utente in-app (disponibile a ogni utente autenticato) */}
        <Link to="/guide" className="btn-icon guide-link" aria-label={t('guide.open')} title={t('guide.open')} data-testid="guide-link">
          <Icon name="book" />
        </Link>
        {/* Campanella con badge dei non letti e pannello delle notifiche (aggiornate in tempo reale via WebSocket) */}
        <NotificationBell />
        <div className="user-menu">
          <button
            type="button"
            className="user-button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            onBlur={(event) => {
              if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node)) setMenuOpen(false);
            }}
          >
            <Icon name="user" />
            <span className="user-email">{user?.email}</span>
            <span className="user-role">{user ? t(`role.${user.role}`) : ''}</span>
          </button>
          {menuOpen && (
            <div className="user-dropdown" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setChangingPassword(true);
                }}
              >
                <Icon name="key" /> {t('auth.changePassword')}
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn-icon logout-button"
          onClick={() => void logout()}
          aria-label={t('auth.logout')}
          title={t('auth.logout')}
        >
          <Icon name="logout" />
        </button>
      </div>
      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
      {reporting && <BugReportDialog onClose={() => setReporting(false)} />}
    </header>
  );
}
