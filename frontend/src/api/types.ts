// Modelli tipizzati che rispecchiano il JSON (snake_case) dell'API /api/v1 (backend/src/lib/serializers.ts).

export type ISODate = string; // "YYYY-MM-DD"
export type ISOTime = string; // "HH:MM"
export type Timestamp = string;

export const ROLES = ['admin', 'project_manager', 'department_manager', 'resource'] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = ['read', 'create', 'update', 'delete', 'approve', 'export'] as const;
export type PermissionAction = (typeof ACTIONS)[number];

export interface User {
  id: number;
  email: string;
  role: Role;
  resource_id: number | null;
  is_active: boolean;
  failed_attempts: number;
  locked_until: Timestamp | null;
  last_login: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface PermissionRow {
  role: Role;
  resource_key: string;
  can_read: boolean;
  can_create: boolean;
  can_update: boolean;
  can_delete: boolean;
  can_approve: boolean;
  can_export: boolean;
  data_scope: string | null;
}

export interface ResourceType {
  id: number;
  name: string;
  color: string | null;
  description: string | null;
  permission_key: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Client {
  id: number;
  name: string;
  contacts: unknown;
  notes: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface ClientAddress {
  id: number;
  client_id: number;
  label: string | null;
  address: string;
  city: string | null;
  postal_code: string | null;
  province: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  notes: string | null;
}

export type PlantType = 'sede_aziendale' | 'cliente';

export interface Plant {
  id: number;
  type: PlantType;
  client_id: number | null;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  notes: string | null;
}

export interface Resource {
  id: number;
  first_name: string;
  last_name: string;
  resource_type_id: number;
  role_label: string | null;
  email: string | null;
  department: string | null;
  color: string | null;
  icon: string | null;
  hidden: boolean;
  sort_order: number;
  hours_per_day: number;
  /** 0 = domenica ... 6 = sabato */
  working_days: number[];
}

export const ABSENCE_TYPES = ['ferie', 'malattia', 'permesso', 'altro'] as const;
export type AbsenceType = (typeof ABSENCE_TYPES)[number];

export interface Absence {
  id: number;
  resource_id: number;
  start_date: ISODate;
  end_date: ISODate;
  type: AbsenceType;
  approved: boolean;
  requested_by: number | null;
  approved_by: number | null;
  notes: string | null;
}

export interface Permit {
  id: number;
  resource_id: number;
  date: ISODate;
  start_time: ISOTime;
  end_time: ISOTime;
  approved: boolean;
  requested_by: number | null;
  approved_by: number | null;
  notes: string | null;
}

export interface TravelBlock {
  id: number;
  resource_id: number;
  start_date: ISODate;
  end_date: ISODate;
  notes: string | null;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: number;
  resource_id: number;
  requested_by: number;
  type: AbsenceType;
  start_date: ISODate;
  end_date: ISODate | null;
  start_time: ISOTime | null;
  end_time: ISOTime | null;
  status: LeaveStatus;
  notes: string | null;
  admin_notes: string | null;
  created_at: Timestamp;
}

export interface LeaveDecision {
  leave_request: LeaveRequest;
  absence: Absence | null;
  permit: Permit | null;
}

export interface NationalHoliday {
  date: ISODate;
  name: string;
}

export interface NationalHolidays {
  country: string;
  year: number;
  holidays: NationalHoliday[];
}

export interface LocalHoliday {
  id: number;
  country_code: string | null;
  plant_id: number | null;
  date: ISODate;
  name: string;
}

export interface TemplateTask {
  name: string;
  description?: string | null;
  planned_hours?: number;
  location_type?: LocationType;
  time_slot_start?: ISOTime | null;
  time_slot_end?: ISOTime | null;
  flexible_date?: boolean;
  saturday_work?: boolean;
  sunday_work?: boolean;
  holiday_work?: boolean;
  annotation?: string | null;
  notes?: string | null;
}

export interface TemplateMilestone {
  name: string;
  offset_days?: number;
  notes?: string | null;
}

export interface Template {
  id: number;
  name: string;
  description: string | null;
  tasks: TemplateTask[];
  milestones: TemplateMilestone[];
}

export type ProjectStatus = 'open' | 'closed';

export interface Project {
  id: number;
  client_id: number | null;
  project_manager_id: number | null;
  name: string;
  description: string | null;
  code: string | null;
  /** Codice identificativo assegnato dal cliente (opzionale, distinto da `code`) */
  client_code: string | null;
  /** Calcolate dal backend: prima data di inizio / ultima scadenza di task e milestone */
  start_date: ISODate | null;
  end_date: ISODate | null;
  status: ProjectStatus;
  notes: string | null;
  general_info: string | null;
  sort_order: number;
  /** Calcolate dal backend come somma sui task del progetto */
  planned_hours: number;
  logged_hours: number;
  remaining_hours: number;
}

export interface ProjectResourceTask {
  task_id: number;
  name: string;
  /** null senza permesso di lettura dei consuntivi / degli slot */
  logged_hours: number | null;
  allocated_hours: number | null;
}

/** Risorsa che ha contribuito a un progetto (GET /projects/:id/resources). */
export interface ProjectResource {
  resource_id: number;
  first_name: string;
  last_name: string;
  resource_type_id: number;
  resource_type_name: string;
  role_label: string | null;
  logged_hours: number | null;
  allocated_hours: number | null;
  tasks: ProjectResourceTask[];
}

export interface Revision {
  id: number;
  project_id: number;
  code: string;
  title: string | null;
  notes: string | null;
  /** Il progetto è aperto se almeno una revisione è aperta, chiuso se tutte sono chiuse. */
  status: ProjectStatus;
}

/** Totali di una cartella: somma dei task discendenti (nessuna ora propria). */
export interface FolderTotals {
  planned_hours: number;
  allocated_hours: number;
  unallocated_hours: number;
  logged_hours: number;
  remaining_hours: number;
  completion_pct: number;
  over_planned: boolean;
  excess_hours: number;
  task_count: number;
}

export interface TaskFolder extends FolderTotals {
  id: number;
  project_id: number;
  revision_id: number | null;
  parent_id: number | null;
  name: string;
  sort_order: number;
}

/** Contatori delle tab del progetto (GET /projects/:id/counts): null senza permesso di lettura della sezione. */
export interface ProjectCounts {
  open_tasks: number | null;
  tasks: number | null;
  interventions: number | null;
  active_issues: number | null;
  attachments: number | null;
  meetings: number | null;
  offers: number | null;
  updates: number | null;
  comments: number | null;
}

export interface Milestone {
  id: number;
  project_id: number;
  name: string;
  date: ISODate;
  notes: string | null;
  completed: boolean;
}

export const TASK_STATUSES = ['open', 'in_progress', 'completed', 'paused', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const LOCATION_TYPES = ['sede', 'cliente', 'remoto'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export interface Task {
  id: number;
  project_id: number;
  revision_id: number | null;
  folder_id: number | null;
  task_owner_id: number | null;
  name: string;
  description: string | null;
  start_date: ISODate | null;
  due_date: ISODate | null;
  time_slot_start: ISOTime | null;
  time_slot_end: ISOTime | null;
  planned_hours: number;
  logged_hours: number;
  remaining_hours: number;
  completion_pct: number;
  allocated_hours: number;
  unallocated_hours: number;
  over_planned: boolean;
  excess_hours: number;
  status: TaskStatus;
  location_type: LocationType;
  address_id: number | null;
  plant_id: number | null;
  flexible_date: boolean;
  saturday_work: boolean;
  sunday_work: boolean;
  holiday_work: boolean;
  annotation: string | null;
  notes: string | null;
  linked_milestone_id: number | null;
  /** Predecessori: l'inizio del task segue la scadenza più tarda tra questi task. */
  start_linked_to_ids: number[];
  /** Successori: la scadenza del task precede l'inizio più vicino tra questi task. */
  end_linked_to_ids: number[];
  sort_order: number;
}

export interface Slot {
  id: number;
  task_id: number;
  resource_id: number;
  start_date: ISODate;
  end_date: ISODate;
  allocated_hours: number;
  load_pct: number;
  /** Straordinario dichiarato per ogni giorno utile (si somma alla capacità normale). */
  overtime_hours_per_day: number;
  allow_saturday: boolean;
  allow_sunday: boolean;
  allow_holidays: boolean;
  notes: string | null;
}

export interface SlotIssue {
  code: string;
  message: string;
  dates?: ISODate[];
  slot_ids?: number[];
}

export interface SlotWriteResult {
  slot: Slot;
  task: Task;
  usable_days: number;
  /** Capacità dello slot, straordinario incluso. */
  capacity_hours: number;
  normal_capacity_hours: number;
  overtime_hours: number;
  warnings: SlotIssue[];
}

export interface SlotEvaluation {
  usable_days: number;
  capacity_hours: number;
  normal_capacity_hours: number;
  overtime_hours: number;
  errors: SlotIssue[];
  warnings: SlotIssue[];
  allocated_hours: number;
}

export interface TimeLog {
  id: number;
  task_id: number;
  resource_id: number;
  slot_id: number | null;
  date: ISODate;
  hours: number;
  notes: string | null;
  created_by: number;
}

export interface TimeLogWriteResult {
  time_log: TimeLog;
  task: Task;
}

export interface DeletedWithTask {
  deleted: true;
  task: Task;
}

// ---------- Sotto-moduli del progetto (Fase 5) ----------

export interface Intervention {
  id: number;
  project_id: number;
  resource_id: number | null;
  date: ISODate;
  description: string;
  hours: number | null;
  notes: string | null;
}

export const ISSUE_SOURCES = ['client', 'internal'] as const;
export type IssueSource = (typeof ISSUE_SOURCES)[number];
export const ISSUE_SEVERITIES = ['bassa', 'media', 'alta', 'critica'] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];
export const ISSUE_STATUSES = ['aperta', 'in-corso', 'chiusa'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export interface Issue {
  id: number;
  project_id: number;
  title: string;
  description: string | null;
  source: IssueSource;
  severity: IssueSeverity;
  status: IssueStatus;
  assigned_to_user_id: number | null;
  linked_task_id: number | null;
  due_date: ISODate | null;
}

export interface IssueTaskResult {
  issue: Issue;
  task: Task;
}

/** file_url è un riferimento (URL http/https/file o percorso) oppure, se `stored`, il percorso del file conservato dal server. */
export interface Attachment {
  id: number;
  project_id: number | null;
  task_id: number | null;
  /** Se presente, il documento è di quell'offerta del progetto. */
  offer_id: number | null;
  title: string;
  file_name: string | null;
  file_url: string | null;
  /** File conservato dal server nella cartella allegati (scaricabile con download_url). */
  stored: boolean;
  size_bytes: number | null;
  /** Percorso relativo all'API del download autenticato (solo se stored). */
  download_url: string | null;
  notes: string | null;
  uploaded_by: number;
  created_at: Timestamp;
}

/** GET /attachments/config: come verrà gestito un allegato (il percorso della cartella solo con settings/read). */
export interface AttachmentsConfig {
  mode: AttachmentsMode;
  copy_enabled: boolean;
  max_mb: number;
  storage_dir: string | null;
}

export type AttachmentsMode = 'link' | 'copy';

/** Setting `task_daily_hours`: ore giornaliere per luogo di esecuzione, usate per calcolare le date dei task collegati. */
export type DailyHours = Record<LocationType, number>;

/** GET/PUT /settings/:key (allegati): value è quello effettivo, is_default indica nessuna riga salvata. */
export interface AppSetting<T> {
  key: string;
  value: T;
  is_default: boolean;
  updated_at: Timestamp | null;
}

export interface Meeting {
  id: number;
  project_id: number | null;
  title: string;
  date: ISODate;
  start_time: ISOTime | null;
  end_time: ISOTime | null;
  recurrent: boolean;
  /** 0 = domenica ... 6 = sabato (solo riunioni ricorrenti) */
  day_of_week: number | null;
  agenda: string | null;
  minutes: string | null;
  notes: string | null;
  resource_ids: number[];
}

export interface OfferLine {
  id: number;
  offer_id: number;
  phase: string;
  estimated_hours: number;
  unit_cost: number;
  sort_order: number;
  notes: string | null;
}

export interface Offer {
  id: number;
  project_id: number;
  title: string;
  code: string | null;
  status: OfferStatus;
  /** Periodo di esecuzione presso il cliente (installazione e assistenza) */
  execution_start: ISODate | null;
  execution_end: ISODate | null;
  /** Markdown */
  notes: string | null;
  total_hours: number;
  total_cost: number;
  lines: OfferLine[];
  created_at: Timestamp;
}

export const OFFER_STATUSES = ['in-corso', 'inviata', 'accettata', 'rifiutata'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export interface ProjectUpdate {
  id: number;
  project_id: number;
  author_id: number;
  title: string;
  content: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CommentMention {
  user_id: number;
  email: string;
}

export interface TaskComment {
  id: number;
  task_id: number;
  author_id: number;
  author_email: string;
  content: string;
  mentions: CommentMention[];
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  type: string;
  /** Testo in inglese generato dal backend: la UI lo localizza in base a `type`. */
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: Timestamp;
}

export interface EmailPayload {
  subject: string;
  recipients: string[];
  html: string;
}

// ---------- Avvisi (GET /utils/warnings) ----------

interface WarningTaskBase {
  task_id: number;
  task_name: string;
  project_id: number;
  project_name: string;
  status: TaskStatus;
  task_owner_id: number | null;
}

export interface ImminentDeadlineWarning extends WarningTaskBase {
  due_date: ISODate;
  /** Negativo se scaduto. */
  days_left: number;
  overdue: boolean;
  remaining_hours: number;
}

export interface OverPlannedWarning extends WarningTaskBase {
  planned_hours: number;
  logged_hours: number;
  excess_hours: number;
}

export type SlotConflictType = 'RESOURCE_OVERLOAD';

export interface SlotConflictWarning {
  type: SlotConflictType;
  resource_id: number;
  resource_name: string;
  dates: ISODate[];
  slot_ids: number[];
}

/** Esito di POST /utils/calculate-dates: task con date variate (prima/dopo) e task con vincoli incompatibili. */
export interface DateChange {
  task_id: number;
  task_name: string;
  start_date: { from: ISODate | null; to: ISODate | null } | null;
  due_date: { from: ISODate | null; to: ISODate | null } | null;
}

export interface CalculateDatesResult {
  project_id: number;
  skipped: boolean;
  reason?: 'PROJECT_CLOSED';
  changed: DateChange[];
  conflicts: number[];
}

export interface TravelConflictWarning {
  resource_id: number;
  resource_name: string;
  slot_id: number;
  task_id: number;
  task_name: string;
  dates: ISODate[];
}

export interface Warnings {
  generated_at: Timestamp;
  from: ISODate;
  to: ISODate;
  days: number;
  imminent_deadlines: ImminentDeadlineWarning[];
  over_planned_tasks: OverPlannedWarning[];
  slot_conflicts: SlotConflictWarning[];
  travel_conflicts: TravelConflictWarning[];
}

export interface CountrySetting {
  key: string;
  value: string;
  is_default: boolean;
  updated_at: Timestamp | null;
}

/** Dump JSON di GET /export (formato versionato, vedi backend/src/services/dataTransfer.ts). */
export interface ExportDump {
  format: string;
  version: number;
  [key: string]: unknown;
}

export type ImportSummary = Record<string, number>;

/** Note di una versione (da CHANGELOG.md, GET /system/release-notes). */
export type ReleaseSectionType = 'added' | 'changed' | 'fixed' | 'removed' | 'other';

export interface ReleaseSection {
  type: ReleaseSectionType;
  title: string;
  items: string[];
}

export interface ReleaseNotes {
  version: string;
  date: string | null;
  sections: ReleaseSection[];
}

export type UpdaterMode = 'none' | 'agent';

export interface SystemVersion {
  version: string;
  commit: string | null;
  updater_mode: UpdaterMode;
  release_notes: ReleaseNotes | null;
}

export interface ReleaseNotesList {
  current_version: string;
  releases: ReleaseNotes[];
}

export type UpdateCheckError = 'OFFLINE' | 'RATE_LIMITED' | 'NOT_FOUND' | 'UNAUTHORIZED' | 'INVALID_RESPONSE';
export type UpdateState = 'idle' | 'running' | 'ok' | 'failed' | 'unknown';

export interface LatestRelease {
  version: string;
  url: string | null;
  published_at: Timestamp | null;
  /** Markdown delle note della release GitHub. */
  notes: string;
}

export interface UpdateStatus {
  id: string | null;
  state: UpdateState;
  step: string | null;
  message: string | null;
  from_version: string | null;
  to_version: string | null;
  started_at: Timestamp | null;
  finished_at: Timestamp | null;
  rolled_back: boolean;
}

export interface PendingUpdateRequest {
  id: string;
  target_version: string;
  from_version: string | null;
  requested_by: string | null;
  requested_at: Timestamp | null;
}

export interface UpdateInfo {
  current: { version: string; commit: string | null };
  updater_mode: UpdaterMode;
  latest: LatestRelease | null;
  update_available: boolean;
  check_error: UpdateCheckError | null;
  checked_at: Timestamp | null;
  agent: { alive: boolean; last_seen: Timestamp | null } | null;
  in_progress: boolean;
  pending_request: PendingUpdateRequest | null;
  status: UpdateStatus;
  log: string[];
}

export type BugReportStatus = 'open' | 'closed';

/** Filtri del planner (query string di /planning) inclusi nel contesto di una segnalazione. */
export interface BugReportPlannerFilters {
  view: string;
  date: string | null;
  project: string | null;
  resources: number[];
  conflicts_only: boolean;
  show_hidden: boolean;
}

/** Stato dell'interfaccia raccolto al momento dell'invio (mai token, cookie, password o contenuto dei campi). */
export interface BugReportContext {
  route: string;
  app_version: string | null;
  language: string;
  theme: string;
  viewport: { width: number; height: number };
  user_agent: string;
  captured_at: string;
  planner_filters?: BugReportPlannerFilters;
}

export interface BugReport {
  id: number;
  reporter_user_id: number | null;
  reporter_email: string | null;
  title: string;
  description: string;
  page_url: string | null;
  page_title: string | null;
  status: BugReportStatus;
  has_screenshot: boolean;
  screenshot_mime: string | null;
  screenshot_size: number | null;
  /** Percorso relativo all'API del download autenticato dello screenshot. */
  screenshot_url: string | null;
  /** Presente solo nel dettaglio e nella risposta all'invio. */
  context?: BugReportContext | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  closed_at: Timestamp | null;
}
