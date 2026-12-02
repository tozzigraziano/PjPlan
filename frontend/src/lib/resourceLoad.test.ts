import { describe, expect, it } from 'vitest';
import { resource, slot } from '../test/factories';
import { buildCalendar, timelineRange } from './planner';
import { computeResourceLoad, loadLevel, utilization } from './resourceLoad';

describe('load levels', () => {
  it('classifies utilisation into heat bands', () => {
    expect(loadLevel(0, 40)).toBe('idle');
    expect(loadLevel(10, 40)).toBe('low');
    expect(loadLevel(20, 40)).toBe('mid');
    expect(loadLevel(34, 40)).toBe('high');
    expect(loadLevel(40, 40)).toBe('high');
    expect(loadLevel(41, 40)).toBe('over');
  });

  it('treats assigned hours with no capacity as overload', () => {
    expect(utilization(5, 0)).toBe(Infinity);
    expect(loadLevel(5, 0)).toBe('over');
    expect(utilization(0, 0)).toBe(0);
  });
});

describe('computeResourceLoad', () => {
  const holidays = new Set(['2027-03-03']);
  const anna = resource({ id: 1 });
  const bob = resource({ id: 2, first_name: 'Bob', hours_per_day: 4 });
  const range = timelineRange('week', '2027-03-01'); // 12 settimane dal lunedì 2027-03-01
  const calendarOf = (r: typeof anna) => buildCalendar(r, holidays);

  it('sums allocated vs available hours per week, with holidays removed from the availability', () => {
    // 8 h/giorno lun-ven; mercoledì 3 marzo festivo → 32 h disponibili nella prima settimana
    const slots = [slot({ id: 1, resource_id: 1, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 16 })];
    const [row] = computeResourceLoad([anna], slots, new Map(), range, 'week', calendarOf);
    expect(row.cells).toHaveLength(12);
    expect(row.cells[0]).toMatchObject({ start: '2027-03-01', end: '2027-03-07', allocated: 16, available: 32, level: 'mid' });
    expect(row.cells[1]).toMatchObject({ allocated: 0, available: 40, level: 'idle' });
    expect(row.allocated).toBe(16);
    expect(row.available).toBe(32 + 40 * 11);
  });

  it('keeps resources separate and flags overload (hours beyond the daily capacity)', () => {
    const slots = [
      slot({ id: 1, resource_id: 2, start_date: '2027-03-01', end_date: '2027-03-01', allocated_hours: 4 }),
      slot({ id: 2, resource_id: 2, start_date: '2027-03-01', end_date: '2027-03-01', allocated_hours: 4 }),
      slot({ id: 3, resource_id: 1, start_date: '2027-03-08', end_date: '2027-03-08', allocated_hours: 2 }),
    ];
    const rows = computeResourceLoad([anna, bob], slots, new Map(), range, 'week', calendarOf);
    const [annaRow, bobRow] = rows;
    expect(annaRow.cells[0].allocated).toBe(0);
    expect(annaRow.cells[1].allocated).toBe(2);
    // Bob: 8 h in un giorno da 4 h → sovraccarico
    expect(bobRow.cells[0]).toMatchObject({ allocated: 8, available: 16, level: 'mid' });
    expect(bobRow.overloadedDays).toBe(1);
  });

  it('uses the provided per-resource calendar (absences) and groups by day or month too', () => {
    const calendars = new Map([[1, buildCalendar(anna, new Set(), [{ start_date: '2027-03-01', end_date: '2027-03-05', approved: true }])]]);
    const [week] = computeResourceLoad([anna], [], calendars, range, 'week', calendarOf);
    expect(week.cells[0].available).toBe(0);
    const [day] = computeResourceLoad([anna], [], new Map(), timelineRange('day', '2027-03-01'), 'day', calendarOf);
    expect(day.cells).toHaveLength(14);
    expect(day.cells[0]).toMatchObject({ start: '2027-03-01', end: '2027-03-01', available: 8 });
    const [month] = computeResourceLoad([anna], [], new Map(), timelineRange('month', '2027-03-15'), 'month', calendarOf);
    expect(month.cells).toHaveLength(6);
    expect(month.cells[0]).toMatchObject({ start: '2027-03-01', end: '2027-03-31' });
  });
});
