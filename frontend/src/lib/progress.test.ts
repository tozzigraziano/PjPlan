import { describe, expect, it } from 'vitest';
import { computeBarScale, deadlineStatus, shareOfPlanned, taskWindow, type DeadlineInput } from './progress';

describe('computeBarScale', () => {
  it('uses planned hours as the 100% reference when nothing exceeds it', () => {
    expect(computeBarScale({ planned: 40, allocated: 30, logged: 10 })).toEqual({
      scaleMax: 40,
      plannedPct: 100,
      allocatedPct: 75,
      unallocatedPct: 25,
      overAllocatedPct: 0,
      loggedPct: 25,
      excessPct: 0,
    });
  });

  it('scales the track to the largest value so excess and over-allocation stay visible', () => {
    const scale = computeBarScale({ planned: 16, allocated: 24, logged: 20 });
    expect(scale.scaleMax).toBe(24);
    expect(scale.plannedPct).toBeCloseTo(66.667, 2);
    expect(scale.allocatedPct).toBeCloseTo(66.667, 2);
    expect(scale.overAllocatedPct).toBeCloseTo(33.333, 2);
    expect(scale.unallocatedPct).toBe(0);
    expect(scale.loggedPct).toBeCloseTo(66.667, 2);
    expect(scale.excessPct).toBeCloseTo(16.667, 2);
  });

  it('returns an empty scale for zero or invalid values', () => {
    expect(computeBarScale({ planned: 0, allocated: 0, logged: 0 }).scaleMax).toBe(0);
    expect(computeBarScale({ planned: Number.NaN, allocated: -3, logged: 0 }).plannedPct).toBe(0);
  });

  it('computes the share of planned hours', () => {
    expect(shareOfPlanned(20, 16)).toBe(125);
    expect(shareOfPlanned(5, 0)).toBe(0);
  });
});

describe('deadlineStatus', () => {
  const base: DeadlineInput = { status: 'open', due_date: '2027-03-31', remaining_hours: 10, unallocated_hours: 0 };
  const today = '2027-03-01';

  it('ignores closed tasks and tasks without deadline', () => {
    expect(deadlineStatus({ ...base, status: 'completed' }, today)).toBe('closed');
    expect(deadlineStatus({ ...base, status: 'cancelled' }, today)).toBe('closed');
    expect(deadlineStatus({ ...base, due_date: null }, today)).toBe('no_deadline');
  });

  it('is late once the due date has passed with remaining hours', () => {
    expect(deadlineStatus(base, '2027-04-01')).toBe('late');
    expect(deadlineStatus({ ...base, remaining_hours: 0 }, '2027-04-01')).toBe('on_track');
  });

  it('is at risk when slots end after the due date', () => {
    expect(deadlineStatus(base, today, '2027-04-02')).toBe('at_risk');
    expect(deadlineStatus(base, today, '2027-03-31')).toBe('on_track');
  });

  it('is at risk with unallocated hours close to the due date only', () => {
    expect(deadlineStatus({ ...base, unallocated_hours: 4 }, '2027-03-20')).toBe('at_risk');
    expect(deadlineStatus({ ...base, unallocated_hours: 4 }, '2027-03-01')).toBe('on_track');
  });
});

describe('taskWindow', () => {
  it('falls back to the first slot start and reports the planned end', () => {
    const slots = [
      { start_date: '2027-03-08', end_date: '2027-03-09' },
      { start_date: '2027-03-01', end_date: '2027-03-03' },
    ];
    expect(taskWindow({ start_date: null, due_date: '2027-03-26' }, slots)).toEqual({
      start: '2027-03-01',
      due: '2027-03-26',
      plannedEnd: '2027-03-09',
    });
    expect(taskWindow({ start_date: '2027-02-20', due_date: null }, [])).toEqual({ start: '2027-02-20', due: null, plannedEnd: null });
  });
});
