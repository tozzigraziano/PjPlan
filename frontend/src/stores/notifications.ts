import { create } from 'zustand';
import { notificationsApi } from '../api/endpoints';
import type { NotificationItem } from '../api/types';
import { tNow } from '../i18n';
import { markAllReadLocally, markReadLocally, notificationText, prependNotification, unreadCount } from '../lib/notifications';
import { useUiStore } from './ui';
import { toast } from './toast';

const PAGE_SIZE = 100;

interface NotificationState {
  items: NotificationItem[];
  loaded: boolean;
  loading: boolean;
  failed: boolean;
  load: () => Promise<void>;
  /** Notifica ricevuta in tempo reale: va in testa all'elenco e mostra un toast. */
  receive: (notification: NotificationItem) => void;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
  reset: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  loaded: false,
  loading: false,
  failed: false,
  load: async () => {
    set({ loading: true });
    try {
      const items = await notificationsApi.list({ limit: PAGE_SIZE });
      set({ items, loaded: true, failed: false });
    } catch {
      set({ failed: true });
    } finally {
      set({ loading: false });
    }
  },
  receive: (notification) => {
    if (get().items.some((item) => item.id === notification.id)) return;
    set({ items: prependNotification(get().items, notification, PAGE_SIZE) });
    toast.info(notificationText(notification, useUiStore.getState().lang, (key, params) => tNow(key, params)));
  },
  markRead: async (id) => {
    const previous = get().items;
    set({ items: markReadLocally(previous, id) });
    try {
      await notificationsApi.markRead(id);
    } catch {
      set({ items: previous });
    }
  },
  markAllRead: async () => {
    const previous = get().items;
    set({ items: markAllReadLocally(previous) });
    try {
      await notificationsApi.markAllRead();
    } catch {
      set({ items: previous });
    }
  },
  reset: () => set({ items: [], loaded: false, loading: false, failed: false }),
}));

export const selectUnread = (state: Pick<NotificationState, 'items'>): number => unreadCount(state.items);
