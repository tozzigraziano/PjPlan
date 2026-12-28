import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from '../../api/types';
import { useAuthStore } from '../../stores/auth';
import { useSystemStore } from '../../stores/system';
import { useToastStore } from '../../stores/toast';
import { useUiStore } from '../../stores/ui';
import { UpdatesPanel } from './UpdatesPanel';

const api = vi.hoisted(() => ({ update: vi.fn(), startUpdate: vi.fn() }));
vi.mock('../../api/endpoints', () => ({ systemApi: api }));

const IDLE = {
  id: null,
  state: 'idle' as const,
  step: null,
  message: null,
  from_version: null,
  to_version: null,
  started_at: null,
  finished_at: null,
  rolled_back: false,
};

const info = (over: Partial<UpdateInfo> = {}): UpdateInfo => ({
  current: { version: '1.0.0', commit: 'abcdef1234567' },
  updater_mode: 'agent',
  latest: { version: '1.1.0', url: 'https://github.com/o/r/releases/tag/v1.1.0', published_at: '2027-02-01T00:00:00Z', notes: '- Una **novità**' },
  update_available: true,
  check_error: null,
  checked_at: '2027-02-02T10:00:00Z',
  agent: { alive: true, last_seen: '2027-02-02T10:00:00Z' },
  in_progress: false,
  pending_request: null,
  status: IDLE,
  log: [],
  ...over,
});

const permission = (canUpdate: boolean) => ({
  settings: {
    role: 'admin' as const,
    resource_key: 'settings',
    can_read: true,
    can_create: false,
    can_update: canUpdate,
    can_delete: false,
    can_approve: false,
    can_export: false,
    data_scope: null,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  useUiStore.setState({ lang: 'it' });
  useAuthStore.setState({ permissions: permission(true) });
  useSystemStore.setState({ update: null });
  useToastStore.setState({ toasts: [] });
});

describe('UpdatesPanel', () => {
  it('without an agent shows the manual instructions and no update button', async () => {
    api.update.mockResolvedValue(info({ updater_mode: 'none', agent: null }));
    render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-manual')).toHaveTextContent('cambiando il tag dell\'immagine in v1.1.0');
    expect(screen.queryByTestId('update-start')).not.toBeInTheDocument();
    expect(screen.getByTestId('update-mode')).toHaveTextContent('Manuale');
    expect(screen.getByTestId('update-current')).toHaveTextContent('v1.0.0 (Commit abcdef12)');
  });

  it('shows the latest version and that the application is up to date', async () => {
    api.update.mockResolvedValue(info({ update_available: false, latest: { version: '1.0.0', url: null, published_at: null, notes: '' } }));
    render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-availability')).toHaveTextContent('aggiornata');
    expect(screen.queryByTestId('update-start')).not.toBeInTheDocument();
  });

  it('reports a failed check without blocking the page', async () => {
    api.update.mockResolvedValue(info({ latest: null, update_available: false, check_error: 'OFFLINE' }));
    render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-check-error')).toHaveTextContent('Impossibile contattare GitHub');
  });

  it('forces a new check with "Controlla aggiornamenti"', async () => {
    api.update.mockResolvedValue(info());
    render(<UpdatesPanel />);
    await userEvent.click(await screen.findByTestId('update-check'));
    expect(api.update).toHaveBeenLastCalledWith(true);
  });

  it('asks for confirmation, then starts the update for the latest version', async () => {
    api.update.mockResolvedValue(info());
    api.startUpdate.mockResolvedValue({ id: 'req-1', target_version: '1.1.0' });
    render(<UpdatesPanel />);
    await userEvent.click(await screen.findByTestId('update-start'));
    expect(screen.getByRole('dialog')).toHaveTextContent('qualche decina di secondi');
    expect(api.startUpdate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('update-confirm'));
    expect(api.startUpdate).toHaveBeenCalledWith('1.1.0');
    expect(await screen.findByTestId('update-progress')).toHaveTextContent('in attesa che l\'agente');
    expect(screen.queryByTestId('update-start')).not.toBeInTheDocument();
  });

  it('disables the button with an explanation when the agent is not alive', async () => {
    api.update.mockResolvedValue(info({ agent: { alive: false, last_seen: '2027-02-02T09:00:00Z' } }));
    render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-start')).toBeDisabled();
    expect(screen.getByTestId('update-agent-offline')).toBeInTheDocument();
    expect(screen.getByTestId('update-mode')).toHaveTextContent('non raggiungibile');
  });

  it('hides the button to who cannot update settings', async () => {
    useAuthStore.setState({ permissions: permission(false) });
    api.update.mockResolvedValue(info());
    render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-availability')).toBeInTheDocument();
    expect(screen.queryByTestId('update-start')).not.toBeInTheDocument();
  });

  it('follows an update to completion, tolerates the restart and reloads the page', async () => {
    const running = info({
      in_progress: true,
      status: { ...IDLE, id: 'req-1', state: 'running', step: 'pull', message: 'Pulling image', to_version: '1.1.0' },
    });
    const finished = info({
      current: { version: '1.1.0', commit: null },
      update_available: false,
      status: { ...IDLE, id: 'req-1', state: 'ok', step: 'done', to_version: '1.1.0' },
    });
    let phase: 'running' | 'down' | 'finished' = 'running';
    api.update.mockImplementation(async () => {
      if (phase === 'down') throw new Error('network');
      return phase === 'running' ? running : finished;
    });
    const onReload = vi.fn();
    render(<UpdatesPanel onReload={onReload} pollMs={15} reloadDelayMs={30} />);
    expect(await screen.findByTestId('update-progress')).toHaveTextContent('Messaggio dell\'agente: Pulling image');
    expect(screen.queryByTestId('update-start')).not.toBeInTheDocument();

    phase = 'down';
    expect(await screen.findByTestId('update-reconnecting')).toBeInTheDocument();
    expect(onReload).not.toHaveBeenCalled();

    phase = 'finished';
    expect(await screen.findByTestId('update-done')).toHaveTextContent('v1.1.0');
    await vi.waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
  });

  it('shows the error, the rollback and the log of a failed update', async () => {
    api.update.mockResolvedValue(
      info({
        status: { ...IDLE, id: 'req-9', state: 'failed', step: 'health', message: 'Health check failed', rolled_back: true, from_version: '1.0.0', to_version: '1.1.0' },
        log: ['pulling', 'health check failed', 'rollback done'],
      }),
    );
    const { container } = render(<UpdatesPanel />);
    expect(await screen.findByTestId('update-last-run')).toHaveTextContent('non riuscito');
    expect(screen.getByTestId('update-log')).toHaveTextContent('health check failed');
    expect(container).toHaveTextContent('È stata ripristinata la versione precedente.');
    // dopo un errore si puo' riprovare
    expect(screen.getByTestId('update-start')).toBeEnabled();
  });

  it('follows an update started elsewhere and failing', async () => {
    const running = info({ in_progress: true, status: { ...IDLE, id: 'req-2', state: 'running', step: 'backup' } });
    const failed = info({
      status: { ...IDLE, id: 'req-2', state: 'failed', step: 'rollback', message: 'boom', rolled_back: true },
      log: ['boom'],
    });
    let current = running;
    api.update.mockImplementation(async () => current);
    render(<UpdatesPanel pollMs={15} />);
    expect(await screen.findByTestId('update-progress')).toBeInTheDocument();
    current = failed;
    await vi.waitFor(() => expect(screen.getByTestId('update-progress')).toHaveTextContent('Aggiornamento non riuscito'));
    expect(screen.getByTestId('update-rolled-back')).toBeInTheDocument();
    expect(screen.getByTestId('update-log')).toHaveTextContent('boom');
  });
});
