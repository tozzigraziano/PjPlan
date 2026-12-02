import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { NotificationItem } from '../api/types';
import { useI18n } from '../i18n';
import { formatDateTime } from '../lib/dates';
import { badgeLabel, notificationTarget, notificationText, unreadCount } from '../lib/notifications';
import { SECTION } from '../lib/permissions';
import { useNotificationSocket } from '../lib/useNotificationSocket';
import { useCan } from '../stores/auth';
import { useNotificationStore } from '../stores/notifications';
import { Icon } from './Icon';

/** Campanella dell'header: badge dei non letti, pannello con l'elenco e aggiornamenti in tempo reale (WebSocket). */
export function NotificationBell() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const canRead = useCan(SECTION.notifications, 'read');
  const canUpdate = useCan(SECTION.notifications, 'update');
  const items = useNotificationStore((state) => state.items);
  const loading = useNotificationStore((state) => state.loading);
  const failed = useNotificationStore((state) => state.failed);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useNotificationSocket(canRead);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!canRead) return null;

  const unread = unreadCount(items);
  const label = unread > 0 ? t('notif.bellUnread', { count: unread }) : t('header.notifications');

  const openItem = (item: NotificationItem) => {
    if (!item.is_read && canUpdate) void useNotificationStore.getState().markRead(item.id);
    const target = notificationTarget(item.link);
    setOpen(false);
    if (target) navigate(target);
  };

  return (
    <div className="notification-menu" ref={rootRef}>
      <button
        type="button"
        className="btn-icon notification-bell"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
        data-testid="notification-bell"
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className="notification-badge" data-testid="notification-badge" aria-hidden="true">
            {badgeLabel(unread)}
          </span>
        )}
      </button>
      {open && (
        <div className="notification-panel" id={panelId} role="region" aria-label={t('notif.title')} data-testid="notification-panel">
          <div className="notification-panel-header">
            <h2>{t('notif.title')}</h2>
            {canUpdate && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={unread === 0}
                onClick={() => void useNotificationStore.getState().markAllRead()}
                data-testid="notification-read-all"
              >
                <Icon name="check-all" size={16} /> {t('notif.markAllRead')}
              </button>
            )}
          </div>
          {failed && <p className="form-error">{t('notif.loadError')}</p>}
          {items.length === 0 ? (
            <p className="text-muted notification-empty">{loading ? t('common.loading') : t('notif.empty')}</p>
          ) : (
            <ul className="notification-list">
              {items.map((item) => {
                const target = notificationTarget(item.link);
                return (
                  <li key={item.id} className={item.is_read ? 'notification-item' : 'notification-item unread'}>
                    <button type="button" onClick={() => openItem(item)} data-testid="notification-item">
                      <span className="notification-text">
                        {!item.is_read && <span className="sr-only">{t('notif.unread')}: </span>}
                        {notificationText(item, lang, t)}
                      </span>
                      <span className="notification-meta text-muted text-small">
                        {formatDateTime(item.created_at, lang)}
                        {target && <Icon name="arrow-right" size={12} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
