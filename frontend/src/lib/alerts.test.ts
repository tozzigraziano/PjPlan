import { describe, expect, it } from 'vitest';
import type { Warnings } from '../api/types';
import { hasMessage } from '../i18n';
import { ALERT_GROUP_ORDER, countsByGroup, countWarnings, groupWarnings } from './alerts';

const warnings: Warnings = {
  generated_at: '2027-03-01T08:00:00.000Z',
  from: '2027-03-01',
  to: '2027-03-15',
  days: 14,
  imminent_deadlines: [
    { task_id: 1, task_name: 'Cablaggio', project_id: 2, project_name: 'Impianto', status: 'open', task_owner_id: null, due_date: '2027-03-10', days_left: 9, overdue: false, remaining_hours: 6 },
    { task_id: 3, task_name: 'Collaudo', project_id: 2, project_name: 'Impianto', status: 'open', task_owner_id: null, due_date: '2027-02-25', days_left: -4, overdue: true, remaining_hours: 2 },
    { task_id: 4, task_name: 'Oggi', project_id: 2, project_name: 'Impianto', status: 'open', task_owner_id: null, due_date: '2027-03-01', days_left: 0, overdue: false, remaining_hours: 1 },
  ],
  over_planned_tasks: [
    { task_id: 5, task_name: 'Staffa', project_id: 2, project_name: 'Impianto', status: 'in_progress', task_owner_id: null, planned_hours: 8, logged_hours: 11, excess_hours: 3 },
  ],
  slot_conflicts: [
    { type: 'SLOT_OVERLAP', resource_id: 7, resource_name: 'Anna Rossi', dates: ['2027-03-02', '2027-03-03'], slot_ids: [1, 2] },
    { type: 'RESOURCE_OVERLOAD', resource_id: 7, resource_name: 'Anna Rossi', dates: ['2027-03-02'], slot_ids: [1, 2] },
  ],
  travel_conflicts: [{ resource_id: 8, resource_name: 'Bob Neri', slot_id: 9, task_id: 6, task_name: 'Posa', dates: ['2027-03-04'] }],
};

describe('groupWarnings', () => {
  it('groups by type in a fixed order with links to the related task, resource and project', () => {
    const groups = groupWarnings(warnings);
    expect(groups.map((g) => g.type)).toEqual([...ALERT_GROUP_ORDER]);
    expect(groups.map((g) => g.items.length)).toEqual([3, 1, 2, 1]);

    const [deadline, overdue, today] = groups[0].items;
    expect(deadline).toMatchObject({ messageKey: 'alerts.deadline.upcoming', severity: 'warning', to: '/projects/2/tasks/1' });
    expect(deadline.extraLinks).toEqual([{ to: '/projects/2', kind: 'project' }]);
    expect(overdue).toMatchObject({ messageKey: 'alerts.deadline.overdue', severity: 'danger', params: { days: 4 } });
    expect(today.messageKey).toBe('alerts.deadline.today');

    expect(groups[1].items[0]).toMatchObject({ messageKey: 'alerts.overPlanned', to: '/projects/2/tasks/5', params: { excess: 3 } });
    expect(groups[2].items.map((i) => i.kindKey)).toEqual(['alerts.kind.SLOT_OVERLAP', 'alerts.kind.RESOURCE_OVERLOAD']);
    expect(groups[2].items[0].to).toBe('/planning?view=day&date=2027-03-02&resources=7');
    expect(groups[3].items[0].extraLinks).toEqual([
      { to: '/resources/8', kind: 'resource' },
      { to: '/tasks/6', kind: 'task' },
    ]);
  });

  it('omits empty groups and counts items overall and per group', () => {
    const only = { ...warnings, imminent_deadlines: [], slot_conflicts: [], travel_conflicts: [] };
    expect(groupWarnings(only).map((g) => g.type)).toEqual(['over_planned_tasks']);
    expect(countWarnings(warnings)).toBe(7);
    expect(countsByGroup(warnings)).toEqual({ imminent_deadlines: 3, over_planned_tasks: 1, slot_conflicts: 2, travel_conflicts: 1 });
    expect(groupWarnings({ ...only, over_planned_tasks: [] })).toEqual([]);
  });

  it('only uses message keys that exist in both the Italian and the English dictionary', () => {
    for (const group of groupWarnings(warnings)) {
      expect(hasMessage(group.titleKey, 'en')).toBe(true);
      expect(hasMessage(group.titleKey, 'it')).toBe(true);
      for (const item of group.items) {
        for (const key of [item.messageKey, item.kindKey].filter((k): k is NonNullable<typeof k> => !!k)) {
          expect(hasMessage(key, 'it')).toBe(true);
          expect(hasMessage(key, 'en')).toBe(true);
        }
      }
    }
  });
});
