// Ordinamento manuale per trascinamento (feedback 50): logica pura sulle liste di id dei fratelli di un contenitore.

/**
 * Nuovo ordine dei fratelli dopo aver messo `id` prima di `beforeId` (null/undefined = in fondo). `id` può provenire
 * da un altro contenitore (non è in `siblings`) o già farne parte (viene spostato). Un `beforeId` sconosciuto o uguale
 * a `id` equivale a "in fondo": chi chiama valida prima che `beforeId` sia davvero un fratello.
 */
export function placeBefore(siblings: readonly number[], id: number, beforeId?: number | null): number[] {
  const rest = siblings.filter((item) => item !== id);
  const index = beforeId == null ? -1 : rest.indexOf(beforeId);
  if (index < 0) return [...rest, id];
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}
