// Servizio unico per le notifiche: salva le righe `notifications` e le recapita in tempo reale ai client WebSocket
// collegati del destinatario (vedi services/websocket.ts). Le rotte chiamano solo questo servizio.
import type { Notification, PrismaClient } from '@prisma/client';
import type { Db } from './calendar';

export interface NotificationInput {
  userId: number;
  type: string;
  message: string;
  /** Percorso della vista dell'applicazione a cui rimanda la notifica (es. /tasks/12). */
  link?: string | null;
}

export type NotificationListener = (notification: Notification) => void;

export class Notifier {
  private readonly listeners = new Map<number, Set<NotificationListener>>();

  constructor(private readonly prisma: PrismaClient) {}

  /** Registra un ascoltatore per le notifiche di un utente; restituisce la funzione di annullamento. */
  subscribe(userId: number, listener: NotificationListener): () => void {
    const set = this.listeners.get(userId) ?? new Set<NotificationListener>();
    set.add(listener);
    this.listeners.set(userId, set);
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(userId) === set) this.listeners.delete(userId);
    };
  }

  /**
   * Salva le notifiche (anche dentro una transazione). Il recapito in tempo reale va fatto solo dopo il commit
   * con publish(); se non serve atomicità usare notify().
   */
  async create(db: Db, items: NotificationInput[]): Promise<Notification[]> {
    if (items.length === 0) return [];
    return db.notification.createManyAndReturn({
      data: items.map((item) => ({
        userId: item.userId,
        type: item.type,
        message: item.message.slice(0, 1000),
        link: item.link ?? null,
      })),
    });
  }

  publish(notifications: Notification[]): void {
    for (const notification of notifications) {
      for (const listener of [...(this.listeners.get(notification.userId) ?? [])]) {
        try {
          listener(notification);
        } catch {
          // un client in errore non deve interrompere il recapito agli altri
        }
      }
    }
  }

  /** Salva e recapita subito (fuori da una transazione). */
  async notify(items: NotificationInput[]): Promise<Notification[]> {
    const created = await this.create(this.prisma, items);
    this.publish(created);
    return created;
  }
}

/** Utenti attivi distinti, escluso l'autore dell'azione: destinatari tipici degli avvisi. */
export function recipientsExcept(userIds: (number | null | undefined)[], actorId: number): number[] {
  return [...new Set(userIds.filter((id): id is number => typeof id === 'number' && id !== actorId))];
}
