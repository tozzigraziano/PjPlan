// Layout personalizzato della dashboard: widget visibili/ordinati, filtri e ordinamento.
// È salvato SOLO nel localStorage del browser, per utente (chiave `pjplan.dashboard.<id utente>`): nessuna
// archiviazione lato server (non prevista dalla specifica). Un valore assente, corrotto o di versione diversa
// ripristina il layout predefinito; widget nuovi (aggiunti in seguito all'app) compaiono in coda.
import { NO_FILTERS, TASK_SORTS, type DashboardFilters, type TaskSort } from './dashboard';

export const WIDGET_IDS = ['projects', 'hours', 'tasksByStatus', 'overPlanned', 'resourceLoad', 'deadlines', 'alerts'] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export interface WidgetState {
  id: WidgetId;
  visible: boolean;
}

export interface DashboardLayout {
  version: 1;
  widgets: WidgetState[];
  filters: DashboardFilters;
  sort: TaskSort;
}

export const LAYOUT_VERSION = 1;
export const layoutKey = (userId: number): string => `pjplan.dashboard.${userId}`;

export function defaultLayout(): DashboardLayout {
  return { version: LAYOUT_VERSION, widgets: WIDGET_IDS.map((id) => ({ id, visible: true })), filters: { ...NO_FILTERS }, sort: 'due' };
}

const isWidgetId = (value: unknown): value is WidgetId => typeof value === 'string' && (WIDGET_IDS as readonly string[]).includes(value);
const idOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

/** Layout tollerante: ignora widget sconosciuti o duplicati e aggiunge in coda quelli mancanti. */
export function normalizeLayout(raw: unknown): DashboardLayout {
  const base = defaultLayout();
  if (typeof raw !== 'object' || raw === null || (raw as { version?: unknown }).version !== LAYOUT_VERSION) return base;
  const source = raw as { widgets?: unknown; filters?: { projectId?: unknown; clientId?: unknown }; sort?: unknown };
  const seen = new Set<WidgetId>();
  const widgets: WidgetState[] = [];
  if (Array.isArray(source.widgets)) {
    for (const entry of source.widgets as { id?: unknown; visible?: unknown }[]) {
      if (!entry || !isWidgetId(entry.id) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      widgets.push({ id: entry.id, visible: entry.visible !== false });
    }
  }
  for (const id of WIDGET_IDS) if (!seen.has(id)) widgets.push({ id, visible: true });
  return {
    version: LAYOUT_VERSION,
    widgets,
    filters: { projectId: idOrNull(source.filters?.projectId), clientId: idOrNull(source.filters?.clientId) },
    sort: TASK_SORTS.includes(source.sort as TaskSort) ? (source.sort as TaskSort) : base.sort,
  };
}

export function toggleWidget(layout: DashboardLayout, id: WidgetId, visible: boolean): DashboardLayout {
  return { ...layout, widgets: layout.widgets.map((widget) => (widget.id === id ? { ...widget, visible } : widget)) };
}

/**
 * Sposta il widget di una posizione rispetto ai widget disponibili all'utente (quelli per cui ha i permessi):
 * quelli non disponibili restano dove sono e non rendono "muto" lo spostamento.
 */
export function moveWidget(layout: DashboardLayout, id: WidgetId, direction: -1 | 1, available: ReadonlySet<WidgetId>): DashboardLayout {
  const index = layout.widgets.findIndex((widget) => widget.id === id);
  if (index === -1) return layout;
  let target = index + direction;
  while (target >= 0 && target < layout.widgets.length && !available.has(layout.widgets[target].id)) target += direction;
  if (target < 0 || target >= layout.widgets.length) return layout;
  const widgets = [...layout.widgets];
  [widgets[index], widgets[target]] = [widgets[target], widgets[index]];
  return { ...layout, widgets };
}

/** Widget da mostrare, nell'ordine scelto dall'utente. */
export function visibleWidgets(layout: DashboardLayout, available: ReadonlySet<WidgetId>): WidgetId[] {
  return layout.widgets.filter((widget) => widget.visible && available.has(widget.id)).map((widget) => widget.id);
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadLayout(userId: number, storage: StorageLike | null = defaultStorage()): DashboardLayout {
  try {
    const raw = storage?.getItem(layoutKey(userId));
    return raw ? normalizeLayout(JSON.parse(raw)) : defaultLayout();
  } catch {
    return defaultLayout();
  }
}

export function saveLayout(userId: number, layout: DashboardLayout, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(layoutKey(userId), JSON.stringify(layout));
  } catch {
    // storage pieno o non disponibile: il layout vale solo per la sessione
  }
}
