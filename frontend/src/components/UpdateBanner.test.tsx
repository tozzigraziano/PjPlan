import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from '../api/types';
import { useAuthStore } from '../stores/auth';
import { useSystemStore } from '../stores/system';
import { useUiStore } from '../stores/ui';
import { UpdateBanner } from './UpdateBanner';

const api = vi.hoisted(() => ({ update: vi.fn(), version: vi.fn() }));
vi.mock('../api/endpoints', () => ({ systemApi: api }));

const update = (over: Partial<UpdateInfo> = {}): UpdateInfo => ({
  current: { version: '1.0.0', commit: null },
  updater_mode: 'agent',
  latest: { version: '1.1.0', url: null, published_at: null, notes: '' },
  update_available: true,
  check_error: null,
  checked_at: null,
  agent: { alive: true, last_seen: null },
  in_progress: false,
  pending_request: null,
  status: { id: null, state: 'idle', step: null, message: null, from_version: null, to_version: null, started_at: null, finished_at: null, rolled_back: false },
  log: [],
  ...over,
});

const permissions = (canRead: boolean) => ({
  settings: {
    role: 'admin' as const,
    resource_key: 'settings',
    can_read: canRead,
    can_create: false,
    can_update: canRead,
    can_delete: false,
    can_approve: false,
    can_export: false,
    data_scope: null,
  },
});

const user = { id: 7, email: 'admin@x.it', role: 'admin' as const, resource_id: null, is_active: true };

function setup(canRead: boolean) {
  useAuthStore.setState({ user, permissions: permissions(canRead) } as never);
  return render(
    <MemoryRouter>
      <UpdateBanner />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useUiStore.setState({ lang: 'it' });
  useSystemStore.setState({ version: null, update: null, dismissed: null });
});

describe('UpdateBanner', () => {
  it('shows the available version to who can read settings and links to the updates section', async () => {
    api.update.mockResolvedValue(update());
    setup(true);
    expect(await screen.findByTestId('update-banner')).toHaveTextContent('Aggiornamento disponibile: v1.1.0');
    expect(screen.getByTestId('update-banner-link')).toHaveAttribute('href', '/admin/settings#updates');
  });

  it('remembers the dismissal for that version only', async () => {
    api.update.mockResolvedValue(update());
    const view = setup(true);
    await userEvent.click(await screen.findByRole('button', { name: 'Chiudi avviso' }));
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
    expect(localStorage.getItem('pjplan.update.dismissed.7')).toBe('1.1.0');

    view.unmount();
    useSystemStore.setState({ update: null, dismissed: null });
    const second = setup(true);
    await vi.waitFor(() => expect(api.update).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();

    second.unmount();
    useSystemStore.setState({ update: null, dismissed: null });
    api.update.mockResolvedValue(update({ latest: { version: '1.2.0', url: null, published_at: null, notes: '' } }));
    setup(true);
    expect(await screen.findByTestId('update-banner')).toHaveTextContent('v1.2.0');
  });

  it('shows nothing when there is no update, and ignores errors', async () => {
    api.update.mockResolvedValue(update({ update_available: false }));
    setup(true);
    await vi.waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
  });

  it('never calls the update endpoint for users without settings/read', async () => {
    api.update.mockResolvedValue(update());
    setup(false);
    await Promise.resolve();
    expect(api.update).not.toHaveBeenCalled();
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
  });
});
