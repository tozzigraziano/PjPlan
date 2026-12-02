// data_scope minimale (Fase 3): solo il valore 'own' restringe i dati a quelli della risorsa collegata
// all'utente (users.resource_id). Gli altri valori ('all', 'department', ...) non applicano filtri.
import type { Request } from 'express';
import { forbidden } from './errors';
import { OWN_SCOPE } from './permissions';

export function isOwnScope(req: Request): boolean {
  return req.dataScope === OWN_SCOPE;
}

/** Filtro per resource_id: undefined = nessun limite; con scope 'own' la risorsa dell'utente (-1 se non collegata). */
export function scopedResourceId(req: Request): number | undefined {
  if (!isOwnScope(req)) return undefined;
  return req.user?.resourceId ?? -1;
}

export function assertResourceInScope(req: Request, resourceId: number): void {
  if (isOwnScope(req) && req.user?.resourceId !== resourceId) {
    throw forbidden('The record is outside your data scope', 'OUT_OF_SCOPE');
  }
}
