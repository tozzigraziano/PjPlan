import { useEffect, useMemo, useState } from 'react';
import { holidaysApi, projectsApi, resourcesApi, slotsApi } from '../../api/endpoints';
import type { Absence, ISODate, Permit, Project, Resource, Slot, Task, TravelBlock } from '../../api/types';
import { maxDate, minDate } from '../../lib/dates';
import { compareProjects } from '../../lib/projectSort';
import { SECTION } from '../../lib/permissions';
import type { TimelineRange } from '../../lib/planner';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useAuthStore } from '../../stores/auth';

export interface Board {
  resources: Resource[];
  projects: Project[];
  tasks: Task[];
  slots: Slot[];
}

export interface Availability {
  absences: Absence[];
  permits: Permit[];
  travelBlocks: TravelBlock[];
}

export interface CalendarData {
  /** Festività valide per tutti (nazionali del paese di default + locali senza sede) con il nome. */
  holidays: Map<ISODate, string>;
  availability: Map<number, Availability>;
  /** Richiesta (risorse, intervallo, permessi) a cui i dati si riferiscono. */
  requestKey: string;
}

const CONCURRENCY = 6;

export interface BoardOptions {
  /** Carica le risorse (permesso resources/read). Default: sì. */
  resources?: boolean;
  /** Carica gli slot dei task con ore assegnate (permesso allocation_slots/read). Default: sì. */
  slots?: boolean;
}

/**
 * Il backend espone gli slot per task (GET /tasks/:id/slots): il planner li aggrega caricando i task dei progetti
 * e gli slot dei soli task con ore assegnate (allocated_hours > 0), con concorrenza limitata.
 */

export async function loadBoard(options: BoardOptions = {}): Promise<Board> {
  const { resources: withResources = true, slots: withSlots = true } = options;
  const [resources, projectList] = await Promise.all([withResources ? resourcesApi.list() : Promise.resolve([]), projectsApi.list()]);
  // Selettori e viste elencano i progetti per codice (ordine naturale) e poi per nome
  const projects = [...projectList].sort(compareProjects);
  const taskLists = await mapLimit(projects, CONCURRENCY, (project) => projectsApi.tasks(project.id));
  const tasks = taskLists.flat();
  const slotLists = withSlots
    ? await mapLimit(
        tasks.filter((task) => task.allocated_hours > 0),
        CONCURRENCY,
        (task) => slotsApi.list(task.id),
      )
    : [];
  return { resources, projects, tasks, slots: slotLists.flat() };
}

export function useBoard() {
  return useAsync(loadBoard, []);
}

/** Intervallo di calendario da caricare: la finestra visibile estesa agli slot che la attraversano. */
export function calendarRange(range: TimelineRange, slots: readonly Slot[]): { from: ISODate; to: ISODate } {
  let from = range.start;
  let to = range.end;
  for (const slot of slots) {
    if (slot.end_date < range.start || slot.start_date > range.end) continue;
    from = minDate(from, slot.start_date);
    to = maxDate(to, slot.end_date);
  }
  return { from, to };
}

/** Festività e disponibilità (assenze, permessi, blocchi trasferte) delle risorse visibili nell'intervallo. */
export function useCalendarData(resourceIds: number[], from: ISODate, to: ISODate) {
  const permissions = useAuthStore((s) => s.permissions);
  const key = resourceIds.join(',');
  const [data, setData] = useState<CalendarData>({ holidays: new Map(), availability: new Map(), requestKey: '' });

  const flags = useMemo(() => {
    const can = (section: string) => permissions[section]?.can_read === true;
    return {
      holidays: can(SECTION.holidays),
      absences: can(SECTION.absences),
      permits: can(SECTION.permits),
      travel: can(SECTION.travelBlocks),
    };
  }, [permissions]);
  const requestKey = `${key}|${from}|${to}|${JSON.stringify(flags)}`;

  useEffect(() => {
    let cancelled = false;
    const ids = key ? key.split(',').map(Number) : [];
    const load = async () => {
      const holidays = new Map<ISODate, string>();
      if (flags.holidays) {
        const years: number[] = [];
        for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) years.push(year);
        const [national, local] = await Promise.all([
          Promise.all(years.map((year) => holidaysApi.national(year).catch(() => null))),
          Promise.all(years.map((year) => holidaysApi.local({ year }).catch(() => []))),
        ]);
        for (const entry of national) for (const holiday of entry?.holidays ?? []) holidays.set(holiday.date, holiday.name);
        // Le festività locali legate a una sede valgono solo per i task di quella sede: non si mostrano sulla corsia
        for (const holiday of local.flat()) if (holiday.plant_id === null) holidays.set(holiday.date, holiday.name);
      }
      const range = { from, to };
      const entries = await mapLimit(ids, CONCURRENCY, async (id) => {
        const [absences, permits, travelBlocks] = await Promise.all([
          flags.absences ? resourcesApi.absences(id, range).catch(() => []) : Promise.resolve([]),
          flags.permits ? resourcesApi.permits(id, range).catch(() => []) : Promise.resolve([]),
          flags.travel ? resourcesApi.travelBlocks(id, range).catch(() => []) : Promise.resolve([]),
        ]);
        return [id, { absences, permits, travelBlocks }] as const;
      });
      if (!cancelled) setData({ holidays, availability: new Map(entries), requestKey });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [key, from, to, flags, requestKey]);

  // `loaded`: i dati si riferiscono alla richiesta corrente (altrimenti sono quelli della precedente o vuoti)
  return useMemo(() => ({ holidays: data.holidays, availability: data.availability, loaded: data.requestKey === requestKey }), [data, requestKey]);
}
