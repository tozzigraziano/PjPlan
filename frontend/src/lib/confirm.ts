import { create } from 'zustand';

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  /** Se presente, mostra un campo di testo facoltativo (es. note dell'approvatore). */
  inputLabel?: string;
  resolve: (result: { confirmed: boolean; value: string }) => void;
}

export const useConfirmStore = create<{ request: ConfirmRequest | null }>(() => ({ request: null }));

/** Conferma modale come Promise: `if (await confirmDialog({...})) ...`. */
export function confirmDialog(options: Omit<ConfirmRequest, 'resolve' | 'inputLabel'>): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.setState({ request: { ...options, resolve: (result) => resolve(result.confirmed) } });
  });
}

/** Conferma con un campo di testo facoltativo; restituisce null se annullata. */
export function promptDialog(options: Omit<ConfirmRequest, 'resolve'> & { inputLabel: string }): Promise<string | null> {
  return new Promise((resolve) => {
    useConfirmStore.setState({
      request: { ...options, resolve: (result) => resolve(result.confirmed ? result.value : null) },
    });
  });
}
