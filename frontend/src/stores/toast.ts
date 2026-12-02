import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  details?: string[];
}

interface ToastState {
  toasts: Toast[];
  push: (kind: ToastKind, message: string, details?: string[]) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;
const DURATION_MS: Record<ToastKind, number> = { success: 4000, info: 5000, warning: 9000, error: 9000 };

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (kind, message, details) => {
    const id = nextId++;
    set({ toasts: [...get().toasts, { id, kind, message, details }].slice(-5) });
    setTimeout(() => get().dismiss(id), DURATION_MS[kind]);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),
}));

export const toast = {
  success: (message: string, details?: string[]) => useToastStore.getState().push('success', message, details),
  error: (message: string, details?: string[]) => useToastStore.getState().push('error', message, details),
  warning: (message: string, details?: string[]) => useToastStore.getState().push('warning', message, details),
  info: (message: string, details?: string[]) => useToastStore.getState().push('info', message, details),
};
