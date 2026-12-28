import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { filterMenu, hasPermission, landingPath, MENU, type MenuItem, type Requirement } from '../../lib/permissions';
import { SHORTCUTS } from '../../lib/shortcuts';
import { useAuthStore } from '../../stores/auth';
import { useAlertsBadge } from '../../stores/alerts';
import { useSystemStore } from '../../stores/system';
import { versionLabel } from '../../lib/updates';
import { useUiStore } from '../../stores/ui';
import { ConfirmHost } from '../Confirm';
import { Icon } from '../Icon';
import { Modal } from '../Modal';
import { Toasts } from '../Toasts';
import { UpdateBanner } from '../UpdateBanner';
import { AccessDenied, Loading } from '../ui';
import { Breadcrumb } from './Breadcrumb';
import { Header } from './Header';

function useMenu(): MenuItem[] {
  const permissions = useAuthStore((state) => state.permissions);
  const user = useAuthStore((state) => state.user);
  return useMemo(() => filterMenu(MENU, permissions, user), [permissions, user]);
}

const GROUP_LABEL = { main: 'nav.groupMain', views: 'nav.groupViews', registry: 'nav.groupRegistry', admin: 'nav.groupAdmin' } as const;

function Sidebar({ items }: { items: MenuItem[] }) {
  const { t } = useI18n();
  const open = useUiStore((state) => state.sidebarOpen);
  const setOpen = useUiStore((state) => state.setSidebarOpen);
  const alertCount = useAlertsBadge();
  const version = useSystemStore((state) => state.version);
  const groups = (['main', 'views', 'registry', 'admin'] as const)
    .map((group) => ({ group, items: items.filter((item) => item.group === group) }))
    .filter((entry) => entry.items.length > 0);

  return (
    <>
      <nav id="app-sidebar" className={open ? 'sidebar open' : 'sidebar'} aria-label={t('nav.main')}>
        {groups.map(({ group, items: groupItems }) => (
          <div className="nav-group" key={group}>
            <p className="nav-group-title">{t(GROUP_LABEL[group])}</p>
            <ul>
              {groupItems.map((item) => (
                <li key={item.id}>
                  <NavLink to={item.to} onClick={() => setOpen(false)} data-testid={`nav-${item.id}`}>
                    <Icon name={item.icon} />
                    <span>{t(item.labelKey)}</span>
                    {item.id === 'alerts' && alertCount !== null && alertCount > 0 && (
                      <span className="nav-badge" data-testid="nav-alerts-count" aria-label={t('alerts.badgeLabel', { count: alertCount })}>
                        {alertCount > 99 ? '99+' : alertCount}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {version && (
          <NavLink to="/whats-new" className="nav-version" data-testid="nav-version" onClick={() => setOpen(false)}>
            {t('whatsNew.title')} · {versionLabel(version.version)}
          </NavLink>
        )}
      </nav>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
    </>
  );
}

// Scorciatoie: "g" seguito da una lettera porta alla sezione; "?" mostra l'elenco (mappa in lib/shortcuts.ts)

function useShortcuts(items: MenuItem[], onHelp: () => void) {
  const navigate = useNavigate();
  useEffect(() => {
    let pendingG = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (event.key === '?') {
        onHelp();
        return;
      }
      if (pendingG) {
        pendingG = false;
        const item = items.find((entry) => entry.id === SHORTCUTS[event.key]);
        if (item) {
          event.preventDefault();
          navigate(item.to);
        }
        return;
      }
      if (event.key === 'g') {
        pendingG = true;
        clearTimeout(timer);
        timer = setTimeout(() => (pendingG = false), 1200);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [items, navigate, onHelp]);
}

function ShortcutsHelp({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal title={t('shortcuts.title')} onClose={onClose} size="sm">
      <dl className="shortcut-list">
        {Object.entries(SHORTCUTS).map(([key, id]) => {
          const item = items.find((entry) => entry.id === id);
          if (!item) return null;
          return (
            <div key={key}>
              <dt>
                <kbd>g</kbd> <kbd>{key}</kbd>
              </dt>
              <dd>{t(item.labelKey)}</dd>
            </div>
          );
        })}
        <div>
          <dt>
            <kbd>?</kbd>
          </dt>
          <dd>{t('shortcuts.help')}</dd>
        </div>
      </dl>
    </Modal>
  );
}

export function AppShell() {
  const { t } = useI18n();
  const items = useMenu();
  const [help, setHelp] = useState(false);
  const reloadPermissions = useAuthStore((state) => state.reloadPermissions);
  const openHelp = useMemo(() => () => setHelp(true), []);
  useShortcuts(items, openHelp);

  // I permessi sono dinamici: si riallineano quando la finestra torna in primo piano
  useEffect(() => {
    const onFocus = () => void reloadPermissions().catch(() => undefined);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [reloadPermissions]);

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">
        {t('nav.skipToContent')}
      </a>
      <Header />
      <div className="app-body">
        <Sidebar items={items} />
        <main id="main-content" className="app-main" tabIndex={-1}>
          <UpdateBanner />
          <Breadcrumb />
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {help && <ShortcutsHelp items={items} onClose={() => setHelp(false)} />}
    </div>
  );
}

/** Rotte protette: attende il ripristino della sessione, altrimenti rimanda al login. */
export function RequireAuth() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <AppShell />;
}

/** Verifica di permesso a livello di pagina (comodità UI: il backend resta l'autorità). */
export function RequirePermission({ requires, any, children }: { requires: Requirement[]; any?: Requirement[]; children: ReactNode }) {
  const permissions = useAuthStore((state) => state.permissions);
  const allowed =
    requires.every((req) => hasPermission(permissions, req.key, req.action)) &&
    (!any || any.some((req) => hasPermission(permissions, req.key, req.action)));
  return allowed ? <>{children}</> : <AccessDenied />;
}

export function Landing() {
  const items = useMenu();
  const user = useAuthStore((state) => state.user);
  return <Navigate to={landingPath(items, user)} replace />;
}

/** Contenitori globali (toast, conferme) montati anche fuori dalla shell, es. nella pagina di login. */
export function GlobalHosts() {
  return (
    <>
      <Toasts />
      <ConfirmHost />
    </>
  );
}
