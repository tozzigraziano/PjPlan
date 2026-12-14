import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dayOfWeek, daysInclusive, diffDays, endOfMonth, isISODate, isoWeek, startOfWeek } from './dates';
import {
  analyzeResourceLoad,
  buildCalendar,
  dateAtOffset,
  dayCapacity,
  endDateForHours,
  groupDays,
  isAssignable,
  moveRange,
  packRows,
  placeRange,
  resizeRange,
  shiftAnchor,
  snapDate,
  summarizeResource,
  timelineRange,
} from './planner';

describe('date helpers', () => {
  it('does calendar arithmetic on ISO dates across months and years', () => {
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2027-03-01', '2027-03-15')).toBe(14);
    expect(daysInclusive('2027-03-01', '2027-03-01')).toBe(1);
    expect(dayOfWeek('2027-03-01')).toBe(1); // lunedì
    expect(startOfWeek('2027-03-07')).toBe('2027-03-01'); // domenica → lunedì precedente
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-01');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    expect(isoWeek('2027-03-01')).toBe(9);
    expect(isISODate('2027-02-30')).toBe(false);
    expect(isISODate('2027-02-28')).toBe(true);
  });
});

describe('timeline', () => {
  it('builds the visible range of each view', () => {
    expect(timelineRange('day', '2027-03-03')).toEqual({ start: '2027-03-01', end: '2027-03-14', days: 14 });
    expect(timelineRange('week', '2027-03-03')).toMatchObject({ start: '2027-03-01', days: 84 });
    expect(timelineRange('month', '2027-03-20')).toMatchObject({ start: '2027-03-01', end: '2027-08-31' });
    expect(shiftAnchor('day', '2027-03-03', 1)).toBe('2027-03-08');
    expect(shiftAnchor('month', '2027-03-20', -1)).toBe('2026-12-01');
  });

  it('groups days by week and month with correct spans', () => {
    const range = timelineRange('day', '2027-03-01');
    const weeks = groupDays(range, 'week');
    expect(weeks.map((g) => [g.start, g.index, g.span])).toEqual([
      ['2027-03-01', 0, 7],
      ['2027-03-08', 7, 7],
    ]);
    const months = groupDays({ start: '2027-03-29', end: '2027-04-04', days: 7 }, 'month');
    expect(months.map((g) => [g.start, g.span])).toEqual([
      ['2027-03-29', 3],
      ['2027-04-01', 4],
    ]);
  });

  it('places ranges on the grid, clipping at the window edges', () => {
    const range = timelineRange('day', '2027-03-01');
    expect(placeRange('2027-03-03', '2027-03-05', range)).toEqual({ column: 3, span: 3, clippedStart: false, clippedEnd: false });
    expect(placeRange('2027-02-20', '2027-03-02', range)).toEqual({ column: 1, span: 2, clippedStart: true, clippedEnd: false });
    expect(placeRange('2027-03-14', '2027-03-20', range)).toMatchObject({ column: 14, span: 1, clippedEnd: true });
    expect(placeRange('2027-04-01', '2027-04-02', range)).toBeNull();
  });

  it('maps pointer offsets to dates and snaps drops by view', () => {
    const range = timelineRange('day', '2027-03-01');
    expect(dateAtOffset(range, 0, 64)).toBe('2027-03-01');
    expect(dateAtOffset(range, 64 * 3 + 10, 64)).toBe('2027-03-04');
    expect(dateAtOffset(range, 99999, 64)).toBe('2027-03-14');
    expect(dateAtOffset(range, -5, 64)).toBe('2027-03-01');
    expect(snapDate('week', '2027-03-04')).toBe('2027-03-01');
    expect(snapDate('month', '2027-03-04')).toBe('2027-03-01');
    expect(snapDate('day', '2027-03-04')).toBe('2027-03-04');
  });
});

describe('slot editing', () => {
  const slot = { start_date: '2027-03-01', end_date: '2027-03-05' };

  it('moving a slot preserves its calendar duration', () => {
    expect(moveRange(slot, '2027-03-10')).toEqual({ start_date: '2027-03-10', end_date: '2027-03-14' });
    expect(moveRange(slot, '2027-02-26')).toEqual({ start_date: '2027-02-26', end_date: '2027-03-02' });
    const moved = moveRange(slot, '2027-12-29');
    expect(diffDays(moved.start_date, moved.end_date)).toBe(diffDays(slot.start_date, slot.end_date));
  });

  it('resizing keeps the opposite edge fixed and never inverts the range', () => {
    expect(resizeRange(slot, 'end', '2027-03-02')).toEqual({ start_date: '2027-03-01', end_date: '2027-03-02' });
    expect(resizeRange(slot, 'end', '2027-02-20')).toEqual({ start_date: '2027-03-01', end_date: '2027-03-01' });
    expect(resizeRange(slot, 'start', '2027-03-04')).toEqual({ start_date: '2027-03-04', end_date: '2027-03-05' });
    expect(resizeRange(slot, 'start', '2027-03-09')).toEqual({ start_date: '2027-03-05', end_date: '2027-03-05' });
  });

  it('stacks overlapping slots on separate rows', () => {
    const rows = packRows([
      { id: 1, start_date: '2027-03-01', end_date: '2027-03-03' },
      { id: 2, start_date: '2027-03-03', end_date: '2027-03-04' },
      { id: 3, start_date: '2027-03-04', end_date: '2027-03-05' },
      { id: 4, start_date: '2027-03-06', end_date: '2027-03-06' },
    ]);
    expect([...rows.entries()]).toEqual([
      [1, 0],
      [2, 1],
      [3, 0],
      [4, 0],
    ]);
  });
});

describe('resource calendar', () => {
  const resource = { hours_per_day: 8, working_days: [1, 2, 3, 4, 5] };
  const calendar = buildCalendar(
    resource,
    new Set(['2027-03-03']),
    [{ start_date: '2027-03-04', end_date: '2027-03-04', approved: true }],
    [{ date: '2027-03-05', start_time: '09:00', end_time: '11:00', approved: true }],
  );

  it('computes daily capacity with weekends, holidays, absences, permits and slot overrides', () => {
    expect(dayCapacity(calendar, '2027-03-01')).toBe(8);
    expect(dayCapacity(calendar, '2027-03-06')).toBe(0); // sabato
    expect(dayCapacity(calendar, '2027-03-06', { allow_saturday: true, allow_sunday: false, allow_holidays: false, load_pct: 100 })).toBe(8);
    expect(dayCapacity(calendar, '2027-03-03')).toBe(0); // festivo
    expect(dayCapacity(calendar, '2027-03-03', { allow_saturday: false, allow_sunday: false, allow_holidays: true, load_pct: 50 })).toBe(4);
    expect(dayCapacity(calendar, '2027-03-04')).toBe(0); // assenza
    expect(dayCapacity(calendar, '2027-03-05')).toBe(6); // permesso di 2 ore
  });

  it('finds the end date that covers the requested hours', () => {
    expect(endDateForHours('2027-03-01', 8, calendar)).toBe('2027-03-01');
    expect(endDateForHours('2027-03-01', 20, calendar)).toBe('2027-03-05'); // 8 + 8 + 0 + 0 + 6
    expect(endDateForHours('2027-03-01', 1000, calendar, undefined, 10)).toBe('2027-03-10');
  });

  it('flags only the days where the summed hours exceed the capacity, not mere overlaps', () => {
    const plain = buildCalendar(resource, new Set());
    const flags = { allow_saturday: false, allow_sunday: false, allow_holidays: false, load_pct: 100 };
    const load = analyzeResourceLoad(
      [
        { id: 1, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 16, ...flags },
        { id: 2, start_date: '2027-03-02', end_date: '2027-03-02', allocated_hours: 4, ...flags },
        { id: 3, start_date: '2027-03-08', end_date: '2027-03-08', allocated_hours: 4, ...flags },
      ],
      plain,
    );
    expect([...load.conflictingSlots].sort()).toEqual([1, 2]);
    expect([...load.overloadedDays]).toEqual(['2027-03-02']);
    expect(summarizeResource(load.load, plain, timelineRange('day', '2027-03-01'))).toEqual({ allocated: 24, available: 80, overtime: 0 });

    // due slot sovrapposti 4 + 4 ore al giorno (somma = capacità): nessun conflitto
    const within = analyzeResourceLoad(
      [
        { id: 1, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 8, ...flags },
        { id: 2, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 8, ...flags },
      ],
      plain,
    );
    expect(within.conflictingSlots.size).toBe(0);
    expect(within.overloadedDays.size).toBe(0);
  });

  it('raises capacity with the overtime declared on a slot, on its usable days only', () => {
    const flags = { allow_saturday: false, allow_sunday: false, allow_holidays: false, load_pct: 100, overtime_hours_per_day: 2 };
    expect(dayCapacity(calendar, '2027-03-01', flags)).toBe(10);
    expect(dayCapacity(calendar, '2027-03-05', flags)).toBe(8); // 6 (permesso) + 2
    expect(dayCapacity(calendar, '2027-03-04', flags)).toBe(0); // assenza: nessuno straordinario
    expect(dayCapacity(calendar, '2027-03-06', flags)).toBe(0); // non lavorativo
    expect(dayCapacity(calendar, '2027-03-01', { ...flags, load_pct: 50 })).toBe(6);
    expect(endDateForHours('2027-03-01', 20, calendar, flags)).toBe('2027-03-02');
  });

  it('counts the declared overtime as extra capacity and summarizes it', () => {
    const plain = buildCalendar(resource, new Set());
    const flags = { allow_saturday: false, allow_sunday: false, allow_holidays: false, load_pct: 100 };
    const slots = [
      { id: 1, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 20, ...flags, overtime_hours_per_day: 2 },
      { id: 2, start_date: '2027-03-02', end_date: '2027-03-02', allocated_hours: 4, ...flags },
    ];
    // 10 h il 1° marzo (8 + 2); il 2: 10 + 4 = 14 > 8 + 2 → sovraccarico
    const load = analyzeResourceLoad(slots, plain);
    expect(load.load.get('2027-03-01')).toBeCloseTo(10);
    expect([...load.overloadedDays]).toEqual(['2027-03-02']);
    expect(load.overtime.get('2027-03-01')).toBe(2);
    expect(summarizeResource(load.load, plain, timelineRange('day', '2027-03-01'), load.overtime)).toMatchObject({ allocated: 24, overtime: 4 });
    // senza il secondo slot lo straordinario assorbe le 10 ore al giorno
    expect(analyzeResourceLoad([slots[0]], plain).overloadedDays.size).toBe(0);
  });

  it('uses the resource capacity on days made usable by slot overrides (e.g. Saturday)', () => {
    const plain = buildCalendar(resource, new Set());
    const flags = { allow_saturday: true, allow_sunday: false, allow_holidays: false, load_pct: 100 };
    const saturday = analyzeResourceLoad([{ id: 1, start_date: '2027-03-06', end_date: '2027-03-06', allocated_hours: 8, ...flags }], plain);
    expect(saturday.overloadedDays.size).toBe(0);
    expect(summarizeResource(saturday.load, plain, timelineRange('day', '2027-03-01'))).toMatchObject({ allocated: 8, available: 88 });
  });

  it('only offers open tasks with unallocated hours for assignment', () => {
    expect(isAssignable({ status: 'open', unallocated_hours: 4 })).toBe(true);
    expect(isAssignable({ status: 'completed', unallocated_hours: 4 })).toBe(false);
    expect(isAssignable({ status: 'in_progress', unallocated_hours: 0 })).toBe(false);
  });
});
