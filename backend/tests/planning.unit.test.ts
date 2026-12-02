import { describe, expect, it } from 'vitest';
import {
  computeSlotDays,
  distributeHours,
  evaluateSlot,
  rescaleAllocatedHours,
  summarizeDays,
  type ResourceCalendar,
  type SlotParams,
} from '../src/lib/capacity';
import { dayOfWeek } from '../src/lib/dates';
import { easterSunday, nationalHolidays } from '../src/lib/holidays';
import { computeAllocation, computeExcess, computeProgress } from '../src/lib/progress';

// Settimana di riferimento: lunedì 2027-03-01 ... domenica 2027-03-07
const MON = '2027-03-01';
const TUE = '2027-03-02';
const WED = '2027-03-03';
const FRI = '2027-03-05';
const SAT = '2027-03-06';
const SUN = '2027-03-07';

function calendar(overrides: Partial<ResourceCalendar> = {}): ResourceCalendar {
  return {
    hoursPerDay: 8,
    workingDays: [1, 2, 3, 4, 5],
    holidays: new Set(),
    absences: [],
    permits: [],
    travelBlocks: [],
    ...overrides,
  };
}

function slot(overrides: Partial<SlotParams> = {}): SlotParams {
  return {
    startDate: MON,
    endDate: SUN,
    loadPct: 100,
    allowSaturday: false,
    allowSunday: false,
    allowHolidays: false,
    ...overrides,
  };
}

const summary = (params: SlotParams, cal: ResourceCalendar) => summarizeDays(computeSlotDays(params, cal));
const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code);

describe('working days', () => {
  it('uses 0 = Sunday ... 6 = Saturday like resources.working_days', () => {
    expect(dayOfWeek(MON)).toBe(1);
    expect(dayOfWeek(SAT)).toBe(6);
    expect(dayOfWeek(SUN)).toBe(0);
  });

  it('counts only the resource working days by default', () => {
    expect(summary(slot(), calendar())).toEqual({ usableDays: 5, capacityHours: 40 });
  });

  it('makes Saturday/Sunday usable per slot without changing the resource working days', () => {
    const cal = calendar();
    expect(summary(slot({ allowSaturday: true }), cal)).toEqual({ usableDays: 6, capacityHours: 48 });
    expect(summary(slot({ allowSunday: true }), cal)).toEqual({ usableDays: 6, capacityHours: 48 });
    expect(summary(slot({ allowSaturday: true, allowSunday: true }), cal).usableDays).toBe(7);
    expect(cal.workingDays).toEqual([1, 2, 3, 4, 5]);
    expect(summary(slot(), cal).usableDays).toBe(5);
  });

  it('respects custom working days (e.g. a Tuesday-Saturday resource)', () => {
    expect(summary(slot(), calendar({ workingDays: [2, 3, 4, 5, 6] }))).toEqual({ usableDays: 5, capacityHours: 40 });
    expect(summary(slot({ startDate: MON, endDate: MON }), calendar({ workingDays: [2, 3, 4, 5, 6] })).usableDays).toBe(0);
  });

  it('excludes holidays unless allow_holidays, which never turns a non-working day into a working one', () => {
    const cal = calendar({ holidays: new Set([WED, SAT]) });
    expect(summary(slot(), cal)).toEqual({ usableDays: 4, capacityHours: 32 });
    expect(summary(slot({ allowHolidays: true }), cal)).toEqual({ usableDays: 5, capacityHours: 40 });
    // sabato festivo: serve sia allow_saturday sia allow_holidays
    expect(summary(slot({ allowSaturday: true }), cal).usableDays).toBe(4);
    expect(summary(slot({ allowSaturday: true, allowHolidays: true }), cal).usableDays).toBe(6);
  });

  it('applies plant-specific local holidays only to slots of tasks in that plant', () => {
    const cal = calendar({ plantHolidays: new Map([[7, new Set([TUE])]]) });
    expect(summary(slot({ plantId: 7 }), cal).usableDays).toBe(4);
    expect(summary(slot({ plantId: 8 }), cal).usableDays).toBe(5);
    expect(summary(slot(), cal).usableDays).toBe(5);
  });

  it('excludes approved absences and reduces capacity by permit hours, scaled by load_pct', () => {
    const cal = calendar({ absences: [{ startDate: TUE, endDate: WED }], permits: [{ date: MON, hours: 2 }] });
    expect(summary(slot(), cal)).toEqual({ usableDays: 3, capacityHours: 22 });
    expect(summary(slot({ loadPct: 50 }), cal)).toEqual({ usableDays: 3, capacityHours: 11 });
    // un permesso che copre l'intera giornata rende il giorno inutilizzabile
    const fullPermit = calendar({ permits: [{ date: MON, hours: 8 }] });
    expect(computeSlotDays(slot({ endDate: MON }), fullPermit)[0].status).toBe('no_capacity');
  });

  it('spreads hours over usable days proportionally to their capacity', () => {
    const cal = calendar({ permits: [{ date: MON, hours: 4 }] });
    const load = distributeHours(computeSlotDays(slot({ endDate: TUE }), cal), 12);
    expect(load.get(MON)).toBeCloseTo(4);
    expect(load.get(TUE)).toBeCloseTo(8);
    expect(distributeHours(computeSlotDays(slot({ startDate: SAT }), cal), 10).size).toBe(0);
  });
});

describe('slot evaluation', () => {
  const base = { calendar: calendar(), locationType: 'sede' as const, otherSlots: [] };

  it('accepts a slot within capacity with no issues', () => {
    const result = evaluateSlot({ ...base, slot: slot(), allocatedHours: 40 });
    expect(result).toEqual({ usable_days: 5, capacity_hours: 40, errors: [], warnings: [] });
  });

  it('rejects hours above the slot capacity', () => {
    expect(codes(evaluateSlot({ ...base, slot: slot(), allocatedHours: 40.5 }).errors)).toEqual(['CAPACITY_EXCEEDED']);
  });

  it('rejects slots without usable days (weekend only)', () => {
    const result = evaluateSlot({ ...base, slot: slot({ startDate: SAT }), allocatedHours: 1 });
    expect(codes(result.errors)).toEqual(['NO_USABLE_DAYS']);
  });

  it('reports partial absences as a warning and full unavailability as an error', () => {
    const partial = evaluateSlot({
      ...base,
      calendar: calendar({ absences: [{ startDate: MON, endDate: TUE }] }),
      slot: slot(),
      allocatedHours: 24,
    });
    expect(partial.errors).toEqual([]);
    expect(partial.warnings).toEqual([expect.objectContaining({ code: 'ABSENCE_OVERLAP', dates: [MON, TUE] })]);

    const full = evaluateSlot({
      ...base,
      calendar: calendar({ absences: [{ startDate: MON, endDate: FRI }] }),
      slot: slot(),
      allocatedHours: 8,
    });
    expect(codes(full.errors)).toEqual(['RESOURCE_UNAVAILABLE']);
  });

  it('blocks client-site tasks on travel-blocked usable days only', () => {
    const cal = calendar({ travelBlocks: [{ startDate: WED, endDate: WED }] });
    const atClient = evaluateSlot({ ...base, calendar: cal, locationType: 'cliente', slot: slot(), allocatedHours: 8 });
    expect(atClient.errors).toEqual([expect.objectContaining({ code: 'TRAVEL_BLOCKED', dates: [WED] })]);
    expect(evaluateSlot({ ...base, calendar: cal, slot: slot(), allocatedHours: 8 }).errors).toEqual([]);
    const weekendBlock = calendar({ travelBlocks: [{ startDate: SAT, endDate: SUN }] });
    const result = evaluateSlot({ ...base, calendar: weekendBlock, locationType: 'cliente', slot: slot(), allocatedHours: 8 });
    expect(result.errors).toEqual([]);
  });

  it('warns about overlapping slots and overload of the resource, without blocking', () => {
    const other = { ...slot({ startDate: WED, endDate: FRI }), id: 9, allocatedHours: 12 }; // 4 h/giorno
    const overloaded = evaluateSlot({ ...base, otherSlots: [other], slot: slot(), allocatedHours: 40 });
    expect(overloaded.errors).toEqual([]);
    expect(overloaded.warnings).toEqual([
      expect.objectContaining({ code: 'SLOT_OVERLAP', slot_ids: [9] }),
      expect.objectContaining({ code: 'RESOURCE_OVERLOAD', dates: [WED, '2027-03-04', FRI] }),
    ]);

    // due slot al 50% nella stessa settimana: sovrapposti ma senza sovraccarico
    const half = { ...slot({ loadPct: 50 }), id: 10, allocatedHours: 20 };
    const shared = evaluateSlot({ ...base, otherSlots: [half], slot: slot({ loadPct: 50 }), allocatedHours: 20 });
    expect(codes(shared.warnings)).toEqual(['SLOT_OVERLAP']);

    // slot non sovrapposti nei giorni utili (l'altro lavora solo il sabato)
    const weekend = { ...slot({ allowSaturday: true, startDate: SAT, endDate: SAT }), id: 11, allocatedHours: 8 };
    expect(evaluateSlot({ ...base, otherSlots: [weekend], slot: slot(), allocatedHours: 40 }).warnings).toEqual([]);
  });
});

describe('rescaling allocated hours', () => {
  it('keeps the hours/capacity ratio when a slot is shortened, moved or extended', () => {
    expect(rescaleAllocatedHours(40, 40, 24)).toBe(24);
    expect(rescaleAllocatedHours(20, 40, 24)).toBe(12);
    expect(rescaleAllocatedHours(20, 40, 40)).toBe(20);
    expect(rescaleAllocatedHours(20, 40, 80)).toBe(40);
  });

  it('never exceeds the new capacity and falls back when the old capacity is zero', () => {
    expect(rescaleAllocatedHours(30, 0, 16)).toBe(16);
    expect(rescaleAllocatedHours(10, 0, 16)).toBe(10);
    expect(rescaleAllocatedHours(10, 40, 0)).toBe(0);
  });
});

describe('task progress formulas', () => {
  it('computes remaining hours and completion percentage', () => {
    expect(computeProgress(80, 10)).toEqual({ remaining_hours: 70, completion_pct: 13 });
    expect(computeProgress(3, 1)).toEqual({ remaining_hours: 2, completion_pct: 33 });
    expect(computeProgress(0.3, 0.1)).toEqual({ remaining_hours: 0.2, completion_pct: 33 });
  });

  it('handles planned_hours = 0', () => {
    expect(computeProgress(0, 0)).toEqual({ remaining_hours: 0, completion_pct: 0 });
    expect(computeProgress(0, 5)).toEqual({ remaining_hours: 0, completion_pct: 0 });
    expect(computeExcess(0, 5)).toEqual({ over_planned: true, excess_hours: 5 });
  });

  it('caps completion at 100 and exposes the excess when logged > planned', () => {
    expect(computeProgress(30, 35)).toEqual({ remaining_hours: 0, completion_pct: 100 });
    expect(computeExcess(30, 35)).toEqual({ over_planned: true, excess_hours: 5 });
    expect(computeExcess(30, 30)).toEqual({ over_planned: false, excess_hours: 0 });
  });

  it('zeroes the remaining hours on explicit closure (completed/cancelled)', () => {
    expect(computeProgress(80, 10, 'completed')).toEqual({ remaining_hours: 0, completion_pct: 13 });
    expect(computeProgress(80, 10, 'cancelled').remaining_hours).toBe(0);
    expect(computeProgress(80, 10, 'paused').remaining_hours).toBe(70);
  });

  it('derives unallocated hours from the slots total', () => {
    expect(computeAllocation(80, 24)).toEqual({ allocated_hours: 24, unallocated_hours: 56 });
    expect(computeAllocation(80, 100)).toEqual({ allocated_hours: 100, unallocated_hours: 0 });
  });
});

describe('national holidays', () => {
  it('computes Easter Sunday (Gregorian computus)', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2038)).toBe('2038-04-25');
    expect(easterSunday(2285)).toBe('2285-03-22');
  });

  it('includes Easter Monday and the fixed Italian holidays', () => {
    const it2026 = nationalHolidays('IT', 2026)!;
    expect(it2026).toContainEqual({ date: '2026-04-06', name: "Lunedì dell'Angelo" });
    expect(it2026.map((h) => h.date)).toEqual(expect.arrayContaining(['2026-01-01', '2026-06-02', '2026-12-26']));
    expect(it2026.map((h) => h.date)).toContain('2026-10-04');
    expect(nationalHolidays('it', 2025)!.map((h) => h.date)).not.toContain('2025-10-04');
    expect(nationalHolidays('IT', 2027)!.find((h) => h.name === "Lunedì dell'Angelo")?.date).toBe('2027-03-29');
  });

  it('returns null for unsupported countries', () => {
    expect(nationalHolidays('XX', 2026)).toBeNull();
  });
});
