import type { SlotIssue } from '../api/types';
import { tNow } from '../i18n';
import { toast } from '../stores/toast';
import { slotIssueMessage } from './errors';

/** Esito di una scrittura su uno slot: conferma e avvisi non bloccanti (data.warnings) localizzati. */
export function announceSlotResult(messageKey: string, warnings: readonly SlotIssue[]): void {
  if (warnings.length > 0) toast.warning(tNow('slots.savedWithWarnings'), warnings.map(slotIssueMessage));
  else toast.success(tNow(messageKey));
}

/** Id degli slot coinvolti negli avvisi (es. SLOT_OVERLAP) da evidenziare nel planner. */
export function slotIdsFromWarnings(warnings: readonly SlotIssue[]): number[] {
  return warnings.flatMap((warning) => warning.slot_ids ?? []);
}

export interface SlotExportFilters {
  /** Id del progetto selezionato nel filtro ("" = tutti). */
  project: string;
  /** Risorse selezionate: l'export accetta una sola risorsa, con più selezioni esporta tutte le risorse. */
  resources: readonly number[];
  range: { start: string; end: string };
  /** Limita l'export al periodo visualizzato nel planner. */
  onlyVisibleRange: boolean;
}

/** Parametri di GET /slots/export derivati dai filtri correnti del planner. */
export function slotExportParams(filters: SlotExportFilters): { project_id?: number; resource_id?: number; from?: string; to?: string } {
  const params: { project_id?: number; resource_id?: number; from?: string; to?: string } = {};
  if (filters.project) params.project_id = Number(filters.project);
  if (filters.resources.length === 1) params.resource_id = filters.resources[0];
  if (filters.onlyVisibleRange) {
    params.from = filters.range.start;
    params.to = filters.range.end;
  }
  return params;
}
