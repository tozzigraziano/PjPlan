import type { ClientAddress, User } from '../api/types';

/** contacts è JSON/Text: viene mostrato e modificato come testo libero. */
export function contactsText(contacts: unknown): string {
  if (contacts === null || contacts === undefined) return '';
  return typeof contacts === 'string' ? contacts : JSON.stringify(contacts, null, 2);
}

export function formatAddress(
  address: Pick<ClientAddress, 'address' | 'city' | 'postal_code' | 'country'> & { province?: string | null },
): string {
  const place = [address.postal_code, address.city, address.province ? `(${address.province})` : null].filter(Boolean).join(' ');
  return [address.address, place, address.country].filter(Boolean).join(', ');
}

export type CoordinateResult = { ok: true; value: number | null } | { ok: false };

/**
 * Coordinata digitata dall'utente: vuota = nessun valore; accetta la virgola decimale; deve essere un numero
 * entro ±limit (90 per la latitudine, 180 per la longitudine).
 */
export function parseCoordinate(text: string, limit: number): CoordinateResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) && Math.abs(value) <= limit ? { ok: true, value } : { ok: false };
}

/** Testo di una coordinata per il campo del modulo (null → vuoto). */
export const coordinateText = (value: number | null | undefined): string => (value === null || value === undefined ? '' : String(value));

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
