import type { ClientAddress, User } from '../api/types';

/** contacts è JSON/Text: viene mostrato e modificato come testo libero. */
export function contactsText(contacts: unknown): string {
  if (contacts === null || contacts === undefined) return '';
  return typeof contacts === 'string' ? contacts : JSON.stringify(contacts, null, 2);
}

export function formatAddress(address: Pick<ClientAddress, 'address' | 'city' | 'postal_code' | 'country'>): string {
  return [address.address, [address.postal_code, address.city].filter(Boolean).join(' '), address.country]
    .filter(Boolean)
    .join(', ');
}

/** Etichetta di un utente referenziato per id (l'elenco utenti è leggibile solo con il permesso "users"). */
export function userLabel(id: number | null | undefined, users: readonly User[], me: User | null): string {
  if (id == null) return '—';
  if (me?.id === id) return me.email;
  return users.find((user) => user.id === id)?.email ?? `#${id}`;
}

/** Colore stabile derivato da un id (es. progetto) per distinguere gli slot nel planner. */
const PALETTE = ['#2563eb', '#0d9488', '#9333ea', '#c2410c', '#0891b2', '#4d7c0f', '#be185d', '#4f46e5', '#b45309', '#0f766e'];
export function colorFor(id: number): string {
  return PALETTE[Math.abs(id) % PALETTE.length];
}
