import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n';
import { errorMessage } from '../lib/errors';
import { useAuthStore } from '../stores/auth';
import { useUiStore } from '../stores/ui';

export function LoginPage() {
  const { t, lang } = useI18n();
  const { theme, toggleTheme, setLang } = useUiStore();
  const status = useAuthStore((state) => state.status);
  const logoutReason = useAuthStore((state) => state.logoutReason);
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'authenticated') return <Navigate to={from && from !== '/login' ? from : '/'} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      // Messaggi generici: non si rivela se l'email esiste; il blocco mostra il tempo di attesa
      if (err instanceof ApiError && err.code === 'INVALID_CREDENTIALS') setError(t('auth.invalidCredentials'));
      else if (err instanceof ApiError && err.status === 400) setError(t('auth.invalidCredentials'));
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-tools">
        <div className="lang-switch" role="group" aria-label={t('header.language')}>
          {(['it', 'en'] as const).map((code) => (
            <button key={code} type="button" className={lang === code ? 'active' : undefined} aria-pressed={lang === code} onClick={() => setLang(code)}>
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme')}
          data-testid="theme-toggle"
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </div>
      <form className="login-card" onSubmit={submit} noValidate={false}>
        <div className="login-brand">
          <img src="/favicon.svg" alt="" width={40} height={40} />
          <h1>{t('app.name')}</h1>
        </div>
        <p className="text-muted">{t('auth.loginIntro')}</p>
        {logoutReason === 'session_expired' && !error && (
          <p className="banner banner-info" role="status">
            {t('auth.sessionExpired')}
          </p>
        )}
        {error && (
          <p className="banner banner-error" role="alert" data-testid="login-error">
            {error}
          </p>
        )}
        <label className="field">
          <span className="field-label">{t('auth.email')}</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span className="field-label">{t('auth.password')}</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? t('auth.signingIn') : t('auth.login')}
        </button>
      </form>
    </div>
  );
}
