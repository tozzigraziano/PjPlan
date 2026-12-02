import { describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '../api/types';
import { backoffDelay, createNotificationSocket, type SocketLike } from './notificationSocket';

class FakeSocket implements SocketLike {
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  closed: { code?: number; reason?: string } | null = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  close(code?: number, reason?: string) {
    this.closed = { code, reason };
  }
  send(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code = 1006) {
    this.onclose?.({ code });
  }
}

const notification = (id: number): NotificationItem => ({
  id,
  user_id: 1,
  type: 'mention',
  message: 'x',
  link: null,
  is_read: false,
  created_at: '2027-01-01T00:00:00.000Z',
});

/** Timer manuale: i callback pianificati vengono eseguiti con fire(). */
function manualTimers() {
  const pending: { id: number; callback: () => void; ms: number }[] = [];
  let next = 1;
  return {
    pending,
    setTimer: (callback: () => void, ms: number) => {
      const id = next++;
      pending.push({ id, callback, ms });
      return id;
    },
    clearTimer: (handle: unknown) => {
      const index = pending.findIndex((entry) => entry.id === handle);
      if (index >= 0) pending.splice(index, 1);
    },
    fire: () => pending.shift()?.callback(),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(tokens: (refresh: boolean) => string | null = (refresh) => (refresh ? 'fresh' : 'stale')) {
  const sockets: FakeSocket[] = [];
  const timers = manualTimers();
  const received: NotificationItem[] = [];
  const getToken = vi.fn(async (refresh: boolean) => tokens(refresh));
  const onReady = vi.fn();
  const statuses: string[] = [];
  const socket = createNotificationSocket({
    buildUrl: (token) => `ws://host/api/v1/ws?token=${token}`,
    getToken,
    onNotification: (item) => received.push(item),
    onReady,
    onStatus: (status) => statuses.push(status),
    createSocket: (url) => {
      const fake = new FakeSocket(url);
      sockets.push(fake);
      return fake;
    },
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  return { socket, sockets, timers, received, getToken, onReady, statuses };
}

describe('backoffDelay', () => {
  it('doubles after each consecutive failure up to the maximum', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((failures) => backoffDelay(failures, 1000, 30_000))).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]);
  });
});

describe('createNotificationSocket', () => {
  it('connects with the current token, reports ready and delivers pushed notifications', async () => {
    const { socket, sockets, received, onReady, statuses } = setup();
    socket.start();
    await flush();
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe('ws://host/api/v1/ws?token=stale');
    sockets[0].send({ type: 'ready', data: { user_id: 1 } });
    sockets[0].send({ type: 'notification', data: notification(7) });
    sockets[0].onmessage?.({ data: 'not json' });
    expect(received.map((item) => item.id)).toEqual([7]);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(['connecting', 'open']);
  });

  it('reconnects with backoff after a drop and keeps the same token when the session had been authenticated', async () => {
    const { socket, sockets, timers, getToken } = setup();
    socket.start();
    await flush();
    sockets[0].send({ type: 'ready', data: { user_id: 1 } });
    sockets[0].drop();
    expect(timers.pending.map((entry) => entry.ms)).toEqual([1000]);
    timers.fire();
    await flush();
    expect(sockets).toHaveLength(2);
    expect(getToken).toHaveBeenLastCalledWith(false);
  });

  it('asks for a refreshed token when the connection fails before authenticating, with growing delays', async () => {
    const { socket, sockets, timers, getToken } = setup();
    socket.start();
    await flush();
    sockets[0].drop();
    expect(timers.pending[0].ms).toBe(1000);
    timers.fire();
    await flush();
    expect(getToken).toHaveBeenLastCalledWith(true);
    expect(sockets[1].url).toBe('ws://host/api/v1/ws?token=fresh');
    sockets[1].drop();
    expect(timers.pending[0].ms).toBe(2000);
    timers.fire();
    await flush();
    sockets[2].send({ type: 'ready', data: { user_id: 1 } });
    sockets[2].drop();
    expect(timers.pending[0].ms).toBe(1000);
  });

  it('stop() closes the socket, cancels the pending reconnect and never reconnects (logout)', async () => {
    const { socket, sockets, timers } = setup();
    socket.start();
    await flush();
    sockets[0].send({ type: 'ready', data: { user_id: 1 } });
    socket.stop();
    expect(sockets[0].closed).toEqual({ code: 1000, reason: 'logout' });
    sockets[0].drop();
    expect(timers.pending).toHaveLength(0);

    const second = setup();
    second.socket.start();
    await flush();
    second.sockets[0].drop();
    expect(second.timers.pending).toHaveLength(1);
    second.socket.stop();
    expect(second.timers.pending).toHaveLength(0);
    expect(second.sockets).toHaveLength(1);
  });

  it('does not open a socket if stopped while the token is being obtained, and retries when no token is available', async () => {
    const early = setup();
    early.socket.start();
    early.socket.stop();
    await flush();
    expect(early.sockets).toHaveLength(0);

    const noToken = setup(() => null);
    noToken.socket.start();
    await flush();
    expect(noToken.sockets).toHaveLength(0);
    expect(noToken.timers.pending).toHaveLength(1);
  });
});
