import { describe, expect, it } from 'vitest';
import type { NotificationItem } from '../api/types';
import { DICTIONARIES, translate } from '../i18n';
import {
  badgeLabel,
  describeNotification,
  markAllReadLocally,
  markReadLocally,
  notificationTarget,
  notificationText,
  prependNotification,
  unreadCount,
} from './notifications';

const make = (id: number, type: string, message: string, extra: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  user_id: 1,
  type,
  message,
  link: null,
  is_read: false,
  created_at: '2027-03-01T10:00:00.000Z',
  ...extra,
});

const text = (n: NotificationItem, lang: 'it' | 'en') =>
  notificationText(n, lang, (key, params) => translate(DICTIONARIES, lang, key, params));

describe('notification localisation', () => {
  it('localises every backend notification type in Italian and English', () => {
    const mention = make(1, 'mention', 'admin@x.it mentioned you in a comment on "Montaggio"');
    expect(text(mention, 'it')).toBe('admin@x.it ti ha menzionato in un commento sul task "Montaggio"');
    expect(text(mention, 'en')).toBe('admin@x.it mentioned you in a comment on the task "Montaggio"');

    const issue = make(4, 'issue_assigned', 'You have been assigned the issue "Perdita olio"');
    expect(text(issue, 'it')).toBe('Ti è stata assegnata la segnalazione "Perdita olio"');

    const over = make(5, 'task_over_planned', 'Task "Cablaggio" exceeded its planned hours (12.5 logged of 10 planned)');
    expect(text(over, 'it')).toBe('Il task "Cablaggio" ha superato le ore pianificate (12.5 h consuntivate su 10 h pianificate)');
    expect(text(over, 'en')).toBe('Task "Cablaggio" exceeded its planned hours (12.5 h logged of 10 h planned)');

    const conflict = make(6, 'assignment_conflict', 'Assignment conflict on task "Cablaggio": overlap on 2027-03-02');
    expect(text(conflict, 'it')).toBe('Conflitto di assegnazione sul task "Cablaggio"');
    expect(text(conflict, 'en')).toBe('Assignment conflict on task "Cablaggio"');
  });

  it('localises the leave outcome, request type and dates', () => {
    const approved = make(2, 'leave_approved', 'Your ferie request (2027-08-02 - 2027-08-06) was approved');
    const itText = text(approved, 'it');
    expect(itText).toMatch(/^La tua richiesta di ferie \(.+ – .+\) è stata approvata$/);
    expect(itText).not.toContain('2027-08-02');
    const rejected = make(3, 'leave_rejected', 'Your permesso request (2027-08-02) was rejected');
    expect(text(rejected, 'it')).toMatch(/^La tua richiesta di permesso \(.+\) è stata respinta$/);
    expect(text(rejected, 'en')).toMatch(/^Your .+ request \(.+\) was rejected$/);
    expect(text(rejected, 'en')).not.toContain('permesso');
  });

  it('extracts the parameters from the server text and falls back to the raw message otherwise', () => {
    expect(describeNotification({ type: 'issue_assigned', message: 'You have been assigned the issue "A "b""' }, 'it').params).toEqual({ title: 'A "b"' });
    expect(describeNotification({ type: 'mention', message: 'something unexpected' }, 'it')).toEqual({
      key: 'notif.unknown',
      params: { message: 'something unexpected' },
    });
    expect(describeNotification({ type: 'future_type', message: 'Hello' }, 'en').key).toBe('notif.unknown');
  });
});

describe('notification links and unread state', () => {
  it('localises the application update notification and keeps unknown texts as they are', () => {
    const updated = make(9, 'app_updated', 'Application updated to version 1.2.0', { link: '/whats-new' });
    expect(text(updated, 'it')).toBe('L\'applicazione è stata aggiornata alla versione 1.2.0');
    expect(text(updated, 'en')).toBe('The application has been updated to version 1.2.0');
    expect(text(make(10, 'app_updated', 'Something else'), 'it')).toBe('Something else');
  });

  it('localises the bug report notification and links to the admin page', () => {
    const report = make(11, 'bug_report', 'New bug report from mario@x.it: Il planner: non carica', { link: '/admin/bug-reports' });
    expect(describeNotification(report, 'it').params).toEqual({ reporter: 'mario@x.it', title: 'Il planner: non carica' });
    expect(text(report, 'it')).toBe('Nuova segnalazione di bug da mario@x.it: Il planner: non carica');
    expect(text(report, 'en')).toBe('New bug report from mario@x.it: Il planner: non carica');
    expect(notificationTarget('/admin/bug-reports')).toBe('/admin/bug-reports');
    expect(text(make(12, 'bug_report', 'Other'), 'it')).toBe('Other');
  });

  it('only follows known internal links', () => {
    expect(notificationTarget('/tasks/12')).toBe('/tasks/12');
    expect(notificationTarget('/projects/3/issues')).toBe('/projects/3/issues');
    expect(notificationTarget('/leave-requests')).toBe('/leave-requests');
    expect(notificationTarget('/whats-new')).toBe('/whats-new');
    expect(notificationTarget('https://evil.example/tasks/1')).toBeNull();
    expect(notificationTarget('//evil.example')).toBeNull();
    expect(notificationTarget('/admin/users')).toBeNull();
    expect(notificationTarget(null)).toBeNull();
  });

  it('counts unread items, marks them read and prepends pushed notifications without duplicates', () => {
    const items = [make(1, 'mention', 'a', { is_read: true }), make(2, 'mention', 'b')];
    expect(unreadCount(items)).toBe(1);
    expect(unreadCount(markReadLocally(items, 2))).toBe(0);
    const pushed = make(3, 'mention', 'c');
    expect(prependNotification(items, pushed).map((item) => item.id)).toEqual([3, 1, 2]);
    expect(prependNotification(prependNotification(items, pushed), pushed).map((item) => item.id)).toEqual([3, 1, 2]);
    expect(unreadCount(markAllReadLocally(prependNotification(items, pushed)))).toBe(0);
    expect(prependNotification(items, pushed, 2).map((item) => item.id)).toEqual([3, 1]);
  });

  it('caps the badge label at 99+', () => {
    expect(badgeLabel(7)).toBe('7');
    expect(badgeLabel(100)).toBe('99+');
  });
});
