import type { BugReportContext, BugReportPlannerFilters } from '../api/types';
import { isISODate } from './dates';
import { PLANNER_VIEWS, type PlannerView } from './planner';

/** Formati dello screenshot accettati dal server (verificati anche sui magic bytes; niente SVG). */
export const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const SCREENSHOT_ACCEPT = SCREENSHOT_TYPES.join(',');

export const isScreenshotType = (type: string): boolean => (SCREENSHOT_TYPES as readonly string[]).includes(type);

/** Primo file immagine ammesso negli appunti (es. screenshot incollato), oppure null. */
export function imageFromClipboard(data: Pick<DataTransfer, 'files'> | null | undefined): File | null {
  const files = Array.from(data?.files ?? []);
  return files.find((file) => isScreenshotType(file.type)) ?? null;
}

const REDACTED = '[redacted]';
/** Nomi di parametri che possono contenere segreti: il valore non viene mai incluso nella segnalazione. */
const SENSITIVE_PARAM = /token|password|passwd|secret|auth|cookie|session|jwt|key|code|credential/i;

/** Query string con il valore dei parametri sensibili sostituito da "[redacted]" (il resto resta invariato). */
export function redactSearch(search: string): string {
  const query = search.replace(/^\?/, '');
  if (query === '') return '';
  const parts = query
    .split('&')
    .filter((part) => part !== '')
    .map((part) => {
      const [name, ...rest] = part.split('=');
      let decoded = name;
      try {
        decoded = decodeURIComponent(name.replace(/\+/g, ' '));
      } catch {
        // nome non decodificabile: si usa così com'è
      }
      return rest.length > 0 && SENSITIVE_PARAM.test(decoded) ? `${name}=${REDACTED}` : part;
    });
  return `?${parts.join('&')}`;
}

/** Percorso + query della pagina corrente, senza frammento (#) e con i parametri sensibili oscurati. */
export const sanitizedPageUrl = (pathname: string, search: string): string => `${pathname}${redactSearch(search)}`;

/** Filtri del planner, letti dalla query string di /planning (dove la pagina li tiene); null fuori dal planner. */
export function plannerFilters(pathname: string, search: string): BugReportPlannerFilters | null {
  if (pathname !== '/planning') return null;
  const params = new URLSearchParams(search);
  const view = params.get('view') as PlannerView;
  const date = params.get('date') ?? '';
  return {
    view: PLANNER_VIEWS.includes(view) ? view : 'week',
    date: isISODate(date) ? date : null,
    project: params.get('project') || null,
    resources: (params.get('resources') ?? '')
      .split(',')
      .filter(Boolean)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
    conflicts_only: params.get('conflicts') === '1',
    show_hidden: params.get('hidden') === '1',
  };
}

export interface BugContextInput {
  pathname: string;
  search: string;
  pageTitle: string;
  language: string;
  theme: string;
  viewport: { width: number; height: number };
  userAgent: string;
  appVersion: string | null;
  now?: Date;
}

export interface CollectedBugContext {
  pageUrl: string;
  pageTitle: string;
  context: BugReportContext;
}

/** Dati precompilati della segnalazione: nessun token, cookie, password né contenuto di campi. */
export function collectBugContext(input: BugContextInput): CollectedBugContext {
  const planner = plannerFilters(input.pathname, input.search);
  return {
    pageUrl: sanitizedPageUrl(input.pathname, input.search).slice(0, 2000),
    pageTitle: input.pageTitle.trim().slice(0, 300),
    context: {
      route: input.pathname,
      app_version: input.appVersion,
      language: input.language,
      theme: input.theme,
      viewport: { width: Math.round(input.viewport.width), height: Math.round(input.viewport.height) },
      user_agent: input.userAgent.slice(0, 300),
      captured_at: (input.now ?? new Date()).toISOString(),
      ...(planner ? { planner_filters: planner } : {}),
    },
  };
}

/** Legge dal browser i dati dell'ambiente (finestra, user agent, titolo della pagina). */
export function collectBrowserBugContext(input: {
  pathname: string;
  search: string;
  language: string;
  theme: string;
  appVersion: string | null;
}): CollectedBugContext {
  return collectBugContext({
    ...input,
    pageTitle: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    userAgent: navigator.userAgent,
  });
}

export interface ContextEntry {
  /** Suffisso della chiave i18n `bugReport.ctx.<key>` */
  key: string;
  value: string;
}

/** Elenco etichetta/valore (testo semplice) dei dati tecnici di una segnalazione, per la sola lettura. */
export function describeContext(
  pageUrl: string | null,
  pageTitle: string | null,
  context: BugReportContext | null | undefined,
  labels: { yes: string; no: string; none: string },
): ContextEntry[] {
  const entries: ContextEntry[] = [];
  if (pageUrl) entries.push({ key: 'url', value: pageUrl });
  if (pageTitle) entries.push({ key: 'pageTitle', value: pageTitle });
  if (!context) return entries;
  entries.push(
    { key: 'language', value: context.language },
    { key: 'theme', value: context.theme },
    { key: 'viewport', value: `${context.viewport.width} × ${context.viewport.height}` },
    { key: 'userAgent', value: context.user_agent },
  );
  if (context.app_version) entries.push({ key: 'appVersion', value: context.app_version });
  const filters = context.planner_filters;
  if (filters) {
    entries.push(
      { key: 'plannerView', value: filters.view },
      { key: 'plannerDate', value: filters.date ?? labels.none },
      { key: 'plannerProject', value: filters.project ?? labels.none },
      { key: 'plannerResources', value: filters.resources.length > 0 ? filters.resources.join(', ') : labels.none },
      { key: 'plannerConflicts', value: filters.conflicts_only ? labels.yes : labels.no },
      { key: 'plannerHidden', value: filters.show_hidden ? labels.yes : labels.no },
    );
  }
  entries.push({ key: 'capturedAt', value: context.captured_at });
  return entries;
}

export interface BugReportFields {
  title: string;
  description: string;
  pageUrl: string;
  pageTitle: string;
  context: BugReportContext;
}

/** Corpo della richiesta: JSON senza screenshot, multipart (con `context` serializzato) con lo screenshot. */
export function bugReportBody(fields: BugReportFields, screenshot: File | null): Record<string, unknown> | FormData {
  const base = {
    title: fields.title.trim(),
    description: fields.description.trim(),
    page_url: fields.pageUrl || null,
    page_title: fields.pageTitle || null,
    context: fields.context,
  };
  if (!screenshot) return base;
  const form = new FormData();
  form.append('title', base.title);
  form.append('description', base.description);
  form.append('page_url', base.page_url ?? '');
  form.append('page_title', base.page_title ?? '');
  form.append('context', JSON.stringify(base.context));
  form.append('file', screenshot);
  return form;
}
