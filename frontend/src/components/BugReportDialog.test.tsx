import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { useToastStore } from '../stores/toast';
import { useUiStore } from '../stores/ui';
import { BugReportDialog } from './BugReportDialog';

const api = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('../api/endpoints', () => ({ bugReportsApi: api }));

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'schermata.png', { type: 'image/png' });

function renderDialog(onClose = vi.fn()) {
  render(
    <MemoryRouter initialEntries={['/planning?view=day&project=4&token=SEGRETO']}>
      <BugReportDialog onClose={onClose} />
    </MemoryRouter>,
  );
  return onClose;
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId('bug-report-title'), 'Il planner non carica');
  await user.type(screen.getByTestId('bug-report-description'), 'Pagina bianca dopo il filtro');
}

beforeEach(() => {
  api.create.mockReset();
  api.create.mockResolvedValue({ id: 1 });
  useUiStore.setState({ lang: 'it', theme: 'dark' });
  useToastStore.setState({ toasts: [] });
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

describe('BugReportDialog', () => {
  it('shows the prefilled technical data read-only, without secrets', async () => {
    const user = userEvent.setup();
    renderDialog();
    const details = screen.getByTestId('bug-report-details');
    expect(details).not.toHaveAttribute('open');
    await user.click(screen.getByText('Dati tecnici inclusi'));
    expect(details).toHaveAttribute('open');
    expect(details).toHaveTextContent('/planning?view=day&project=4&token=[redacted]');
    expect(details).toHaveTextContent('Planner: vista');
    expect(details).not.toHaveTextContent('SEGRETO');
    expect(details.querySelectorAll('input, textarea')).toHaveLength(0);
  });

  it('sends the report as JSON without a screenshot and confirms with a toast', async () => {
    const user = userEvent.setup();
    const onClose = renderDialog();
    await fill(user);
    await user.click(screen.getByTestId('bug-report-submit'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const body = api.create.mock.calls[0][0] as Record<string, unknown>;
    expect(body).toMatchObject({ title: 'Il planner non carica', description: 'Pagina bianca dopo il filtro', page_url: '/planning?view=day&project=4&token=[redacted]' });
    expect(body.context).toMatchObject({ route: '/planning', language: 'it', theme: 'dark', planner_filters: { view: 'day', project: '4' } });
    expect(JSON.stringify(body)).not.toContain('SEGRETO');
    expect(useToastStore.getState().toasts[0]).toMatchObject({ kind: 'success' });
  });

  it('previews a chosen screenshot, lets the user remove it and sends it as multipart', async () => {
    const user = userEvent.setup();
    renderDialog();
    await fill(user);
    await user.upload(screen.getByTestId('bug-report-file'), png());
    expect(screen.getByTestId('bug-report-preview')).toHaveAttribute('src', 'blob:preview');
    expect(screen.getByTestId('bug-report-chosen')).toHaveTextContent('schermata.png');

    await user.click(screen.getByTestId('bug-report-remove'));
    expect(screen.queryByTestId('bug-report-preview')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');

    await user.upload(screen.getByTestId('bug-report-file'), png());
    await user.click(screen.getByTestId('bug-report-submit'));
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const body = api.create.mock.calls[0][0] as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get('file') as File).name).toBe('schermata.png');
    expect(body.get('title')).toBe('Il planner non carica');
  });

  it('accepts a screenshot pasted from the clipboard and rejects other formats', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderDialog();
    fireEvent.paste(screen.getByTestId('bug-report-description'), { clipboardData: { files: [png()] } });
    expect(await screen.findByTestId('bug-report-preview')).toBeInTheDocument();

    await user.click(screen.getByTestId('bug-report-remove'));
    await user.upload(screen.getByTestId('bug-report-file'), new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }));
    expect(screen.getByTestId('bug-report-file-error')).toBeInTheDocument();
    expect(screen.queryByTestId('bug-report-preview')).toBeNull();
  });

  it('keeps the dialog open and shows the error when the server rejects the report', async () => {
    api.create.mockRejectedValue(new ApiError(422, 'INVALID_SCREENSHOT', 'bad image'));
    const user = userEvent.setup();
    const onClose = renderDialog();
    await fill(user);
    await user.click(screen.getByTestId('bug-report-submit'));
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.kind).toBe('error'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('bug-report-form')).toBeInTheDocument();
  });
});
