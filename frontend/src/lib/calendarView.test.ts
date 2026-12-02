import { describe, expect, it } from 'vitest';
import type { Absence, Meeting, Milestone, TravelBlock } from '../api/types';
import { project, resource, slot, task } from '../test/factories';
import {
  buildCalendarItems,
  CALENDAR_TYPES,
  filterCalendarItems,
  groupByDay,
  meetingDates,
  monthGrid,
  type CalendarSources,
  type CalendarItemType,
} from './calendarView';

const meeting = (overrides: Partial<Meeting> = {}): Meeting => ({
  id: 1,
  project_id: 1,
  title: 'Riunione',
  date: '2027-03-02',
  start_time: '09:30',
  end_time: null,
  recurrent: false,
  day_of_week: null,
  agenda: null,
  minutes: null,
  notes: null,
  resource_ids: [],
  ...overrides,
});

const milestone = (overrides: Partial<Milestone> = {}): Milestone => ({ id: 1, project_id: 1, name: 'Consegna', date: '2027-03-12', notes: null, completed: false, ...overrides });
const absence = (overrides: Partial<Absence> = {}): Absence => ({
  id: 1,
  resource_id: 1,
  start_date: '2027-03-08',
  end_date: '2027-03-10',
  type: 'ferie',
  approved: true,
  requested_by: null,
  approved_by: null,
  notes: null,
  ...overrides,
});
const travel = (overrides: Partial<TravelBlock> = {}): TravelBlock => ({ id: 1, resource_id: 2, start_date: '2027-03-15', end_date: '2027-03-16', notes: null, ...overrides });

const source: CalendarSources = {
  tasks: [
    task({ id: 1, project_id: 1, name: 'Montaggio', due_date: '2027-03-05' }),
    task({ id: 2, project_id: 2, name: 'Fuori mese', due_date: '2027-04-20' }),
    task({ id: 3, project_id: 1, name: 'Annullato', due_date: '2027-03-06', status: 'cancelled' }),
    task({ id: 4, project_id: 1, name: 'Senza data' }),
  ],
  projects: [project({ id: 1, name: 'Impianto' }), project({ id: 2, name: 'Altro' })],
  slots: [slot({ task_id: 1, resource_id: 1 })],
  milestones: [milestone(), milestone({ id: 2, project_id: 2, name: 'Fuori', date: '2027-05-01' })],
  meetings: [meeting(), meeting({ id: 2, title: 'Settimanale', recurrent: true, day_of_week: 1, date: '2027-03-01', project_id: null, resource_ids: [2] })],
  resources: [resource({ id: 1 }), resource({ id: 2, first_name: 'Bob', last_name: 'Neri' })],
  absences: [absence(), absence({ id: 2, approved: false })],
  travelBlocks: [travel()],
  holidays: new Map([['2027-03-19', 'San Giuseppe']]),
};
const range = { start: '2027-03-01', end: '2027-03-31' };

describe('buildCalendarItems', () => {
  const items = buildCalendarItems(source, range);
  const byType = (type: CalendarItemType) => items.filter((item) => item.type === type);

  it('aggregates task due dates (no cancelled/undated/out-of-range), milestones and holidays with links', () => {
    expect(byType('task_due').map((i) => [i.title, i.date, i.to])).toEqual([['Montaggio', '2027-03-05', '/projects/1/tasks/1']]);
    expect(byType('task_due')[0]).toMatchObject({ detail: 'Impianto', projectId: 1, resourceIds: [1] });
    expect(byType('milestone').map((i) => [i.title, i.to])).toEqual([['Consegna', '/projects/1']]);
    expect(byType('holiday').map((i) => [i.date, i.title])).toEqual([['2027-03-19', 'San Giuseppe']]);
  });

  it('expands multi-day absences (approved only) and travel blocks, one item per day', () => {
    expect(byType('absence').map((i) => i.date)).toEqual(['2027-03-08', '2027-03-09', '2027-03-10']);
    expect(byType('absence')[0]).toMatchObject({ title: 'Anna Rossi', detail: 'ferie', to: '/resources/1', resourceIds: [1] });
    expect(byType('travel').map((i) => [i.date, i.title])).toEqual([['2027-03-15', 'Bob Neri'], ['2027-03-16', 'Bob Neri']]);
  });

  it('clips multi-day items to the visible window', () => {
    const clipped = buildCalendarItems({ ...source, absences: [absence({ start_date: '2027-02-27', end_date: '2027-03-02' })] }, range);
    expect(clipped.filter((i) => i.type === 'absence').map((i) => i.date)).toEqual(['2027-03-01', '2027-03-02']);
  });

  it('expands weekly recurring meetings from their start date on the chosen weekday', () => {
    expect(byType('meeting').filter((i) => i.title === 'Settimanale').map((i) => i.date)).toEqual(['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29']);
    expect(byType('meeting').find((i) => i.title === 'Riunione')).toMatchObject({ date: '2027-03-02', detail: '09:30 · Impianto', to: '/projects/1/meetings' });
    expect(byType('meeting').find((i) => i.title === 'Settimanale')?.to).toBeNull();
    // la ricorrenza non parte prima della data di inizio
    expect(meetingDates({ date: '2027-03-15', recurrent: true, day_of_week: 1 }, '2027-03-01', '2027-03-31')).toEqual(['2027-03-15', '2027-03-22', '2027-03-29']);
    expect(meetingDates({ date: '2027-03-15', recurrent: false, day_of_week: null }, '2027-04-01', '2027-04-30')).toEqual([]);
  });
});

describe('filterCalendarItems and day grouping', () => {
  const items = buildCalendarItems(source, range);
  const all = new Set<CalendarItemType>(CALENDAR_TYPES);

  it('filters by type', () => {
    const only = filterCalendarItems(items, { types: new Set<CalendarItemType>(['milestone']), projectId: null, resourceId: null });
    expect(only.map((i) => i.type)).toEqual(['milestone']);
    expect(filterCalendarItems(items, { types: new Set(), projectId: null, resourceId: null })).toEqual([]);
  });

  it('filters by project keeping global items (absences, travel, holidays)', () => {
    const result = filterCalendarItems(items, { types: all, projectId: 2, resourceId: null });
    expect(result.some((i) => i.type === 'task_due')).toBe(false);
    expect(result.some((i) => i.type === 'absence')).toBe(true);
    expect(result.some((i) => i.type === 'holiday')).toBe(true);
  });

  it('filters by resource keeping items not tied to resources, and hiding items of other resources', () => {
    const result = filterCalendarItems(items, { types: all, projectId: null, resourceId: 1 });
    expect(result.filter((i) => i.type === 'task_due')).toHaveLength(1);
    expect(result.filter((i) => i.type === 'absence')).toHaveLength(3);
    expect(result.filter((i) => i.type === 'travel')).toHaveLength(0);
    expect(result.some((i) => i.title === 'Settimanale')).toBe(false); // partecipa solo la risorsa 2
    expect(result.some((i) => i.type === 'milestone')).toBe(true);
  });

  it('groups by day sorted by type then title', () => {
    const byDay = groupByDay(items);
    expect(byDay.get('2027-03-08')?.map((i) => i.type)).toEqual(['absence', 'meeting']);
    expect(byDay.get('2027-03-19')?.map((i) => i.type)).toEqual(['holiday']);
    expect(byDay.get('2027-03-20')).toBeUndefined();
  });
});

describe('monthGrid', () => {
  it('covers whole Monday-Sunday weeks around the month', () => {
    const grid = monthGrid('2027-03-17');
    expect(grid.month).toBe('2027-03-01');
    expect(grid.start).toBe('2027-03-01'); // 1 marzo 2027 è un lunedì
    expect(grid.end).toBe('2027-04-04');
    expect(grid.weeks).toHaveLength(5);
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);
    // febbraio 2027 inizia di lunedì e ha 28 giorni → 4 settimane esatte
    expect(monthGrid('2027-02-10').weeks).toHaveLength(4);
    expect(monthGrid('2027-05-10').weeks[0][0]).toBe('2027-04-26');
  });
});
