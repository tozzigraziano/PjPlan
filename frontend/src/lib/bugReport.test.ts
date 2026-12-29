import { describe, expect, it } from 'vitest';
import {
  bugReportBody,
  collectBugContext,
  describeContext,
  imageFromClipboard,
  plannerFilters,
  redactSearch,
  sanitizedPageUrl,
} from './bugReport';

const base = {
  pathname: '/projects/3/tasks',
  search: '',
  pageTitle: '  Progetto Impianto  ',
  language: 'it',
  theme: 'dark',
  viewport: { width: 1280.4, height: 720 },
  userAgent: 'Mozilla/5.0 Test',
  appVersion: '1.2.0',
  now: new Date('2027-03-01T10:00:00.000Z'),
};

describe('redaction of the page URL', () => {
  it('hides the value of sensitive query parameters and keeps the rest', () => {
    expect(redactSearch('?project=3&token=abc.def&view=week')).toBe('?project=3&token=[redacted]&view=week');
    expect(redactSearch('?access_token=x&Password=y&refresh%5Ftoken=z&apiKey=k&session_id=s')).toBe(
      '?access_token=[redacted]&Password=[redacted]&refresh%5Ftoken=[redacted]&apiKey=[redacted]&session_id=[redacted]',
    );
    expect(redactSearch('?flag')).toBe('?flag');
    expect(redactSearch('')).toBe('');
    expect(redactSearch('?')).toBe('');
  });

  it('never includes the fragment', () => {
    expect(sanitizedPageUrl('/planning', '?view=day')).toBe('/planning?view=day');
    expect(sanitizedPageUrl('/login', '?code=123')).toBe('/login?code=[redacted]');
  });
});

describe('planner filters', () => {
  it('are read from the planner query string only on /planning', () => {
    expect(plannerFilters('/projects', '?project=3')).toBeNull();
    expect(plannerFilters('/planning', '')).toEqual({
      view: 'week',
      date: null,
      project: null,
      resources: [],
      conflicts_only: false,
      show_hidden: false,
    });
    expect(plannerFilters('/planning', '?view=month&date=2027-03-01&project=7&resources=2,x,5&conflicts=1&hidden=1')).toEqual({
      view: 'month',
      date: '2027-03-01',
      project: '7',
      resources: [2, 5],
      conflicts_only: true,
      show_hidden: true,
    });
    expect(plannerFilters('/planning', '?view=year&date=boom')).toMatchObject({ view: 'week', date: null });
  });
});

describe('context collection', () => {
  it('collects only technical data of the page and the environment', () => {
    const { pageUrl, pageTitle, context } = collectBugContext({ ...base, search: '?token=secret&tab=hours' });
    expect(pageUrl).toBe('/projects/3/tasks?token=[redacted]&tab=hours');
    expect(pageTitle).toBe('Progetto Impianto');
    expect(context).toEqual({
      route: '/projects/3/tasks',
      app_version: '1.2.0',
      language: 'it',
      theme: 'dark',
      viewport: { width: 1280, height: 720 },
      user_agent: 'Mozilla/5.0 Test',
      captured_at: '2027-03-01T10:00:00.000Z',
    });
    expect(JSON.stringify(context)).not.toContain('secret');
  });

  it('adds the planner filters on the planner and truncates long values', () => {
    const { context, pageUrl } = collectBugContext({
      ...base,
      pathname: '/planning',
      search: `?view=day&project=2&pad=${'x'.repeat(3000)}`,
      userAgent: 'u'.repeat(1000),
    });
    expect(context.planner_filters).toMatchObject({ view: 'day', project: '2' });
    expect(context.user_agent).toHaveLength(300);
    expect(pageUrl).toHaveLength(2000);
  });

  it('describes the context as read-only label/value pairs', () => {
    const labels = { yes: 'Sì', no: 'No', none: 'Nessuno' };
    const collected = collectBugContext({ ...base, pathname: '/planning', search: '?conflicts=1' });
    const entries = describeContext(collected.pageUrl, collected.pageTitle, collected.context, labels);
    const byKey = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));
    expect(byKey).toMatchObject({
      url: '/planning?conflicts=1',
      viewport: '1280 × 720',
      appVersion: '1.2.0',
      plannerView: 'week',
      plannerDate: 'Nessuno',
      plannerConflicts: 'Sì',
      plannerHidden: 'No',
    });
    expect(describeContext(null, null, null, labels)).toEqual([]);
  });
});

describe('screenshot and request body', () => {
  const fields = { title: '  Errore  ', description: ' Non carica ', pageUrl: '/planning', pageTitle: '', context: collectBugContext(base).context };

  it('sends JSON without a screenshot', () => {
    expect(bugReportBody(fields, null)).toEqual({
      title: 'Errore',
      description: 'Non carica',
      page_url: '/planning',
      page_title: null,
      context: fields.context,
    });
  });

  it('sends multipart with the serialized context when a screenshot is attached', () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    const body = bugReportBody(fields, file) as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('title')).toBe('Errore');
    expect(body.get('page_title')).toBe('');
    expect(JSON.parse(String(body.get('context')))).toEqual(fields.context);
    expect((body.get('file') as File).name).toBe('shot.png');
  });

  it('takes only allowed images from the clipboard', () => {
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    const svg = new File(['x'], 'a.svg', { type: 'image/svg+xml' });
    const text = new File(['x'], 'a.txt', { type: 'text/plain' });
    expect(imageFromClipboard({ files: [text, svg, png] as unknown as FileList })).toBe(png);
    expect(imageFromClipboard({ files: [svg] as unknown as FileList })).toBeNull();
    expect(imageFromClipboard(null)).toBeNull();
  });
});
