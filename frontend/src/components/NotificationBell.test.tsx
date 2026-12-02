import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '../api/types';
import { useAuthStore } from '../stores/auth';
import { useNotificationStore } from '../stores/notifications';
import { useToastStore } from '../stores/toast';
import { useUiStore } from '../stores/ui';
import { NotificationBell } from './NotificationBell';

const api = vi.hoisted(() => ({ markRead: vi.fn(), markAllRead: vi.fn(), list: vi.fn() }));
vi.mock('../api/endpoints', () => ({ notificationsApi: api }));
vi.mock('../lib/useNotificationSocket', () => ({ useNotificationSocket: vi.fn() }));

const item = (id: number, over: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  user_id: 1,
  type: 'mention',
  message: 'mario@x.it mentioned you in a comment on "Montaggio"',
  link: '/tasks/5',
  is_read: false,
  created_at: '2027-03-01T10:00:00.000Z',
  ...over,
});

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderBell() {
  return render(
    <MemoryRouter initialEntries={['/start']}>
      <NotificationBell />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const permission = (read: boolean, update: boolean) => ({
  notifications: {
    role: 'resource' as const,
    resource_key: 'notifications',
    can_read: read,
    can_create: false,
    can_update: update,
    can_delete: false,
    can_approve: false,
    can_export: false,
    data_scope: null,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  api.markRead.mockResolvedValue({});
  api.markAllRead.mockResolvedValue({ updated: 2 });
  useUiStore.setState({ lang: 'it' });
  useAuthStore.setState({ permissions: permission(true, true) });
  useNotificationStore.setState({ items: [item(1), item(2, { type: 'issue_assigned', message: 'You have been assigned the issue "Perdita"', link: '/projects/3/issues' }), item(3, { is_read: true, link: null })] });
  useToastStore.setState({ toasts: [] });
});

describe('NotificationBell', () => {
  it('shows the unread badge and an accessible label with the count', () => {
    renderBell();
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Notifiche: 2 non lette' })).toBeInTheDocument();
  });

  it('lists notifications localised by type and navigates to the related entity, marking it read', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByTestId('notification-bell'));
    const panel = screen.getByTestId('notification-panel');
    expect(within(panel).getAllByText(/mario@x.it ti ha menzionato in un commento sul task "Montaggio"/)).toHaveLength(2);
    expect(within(panel).getByText('Ti è stata assegnata la segnalazione "Perdita"')).toBeInTheDocument();
    await user.click(within(panel).getByText(/Perdita/));
    expect(api.markRead).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('where')).toHaveTextContent('/projects/3/issues');
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
  });

  it('marks all as read', async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByTestId('notification-bell'));
    await user.click(screen.getByTestId('notification-read-all'));
    expect(api.markAllRead).toHaveBeenCalled();
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
  });

  it('shows an empty state, and renders nothing without the notifications permission', async () => {
    const user = userEvent.setup();
    useNotificationStore.setState({ items: [] });
    const { unmount } = renderBell();
    await user.click(screen.getByTestId('notification-bell'));
    expect(screen.getByText('Nessuna notifica.')).toBeInTheDocument();
    unmount();
    useAuthStore.setState({ permissions: permission(false, false) });
    renderBell();
    expect(screen.queryByTestId('notification-bell')).not.toBeInTheDocument();
  });

  it('prepends a pushed notification and raises a localised toast', () => {
    renderBell();
    useNotificationStore.getState().receive(item(9, { type: 'issue_assigned', message: 'You have been assigned the issue "Nuova"' }));
    expect(useNotificationStore.getState().items[0].id).toBe(9);
    expect(useToastStore.getState().toasts[0].message).toBe('Ti è stata assegnata la segnalazione "Nuova"');
    // un duplicato (es. dopo la riconnessione) non produce un secondo toast
    useNotificationStore.getState().receive(item(9));
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });
});
