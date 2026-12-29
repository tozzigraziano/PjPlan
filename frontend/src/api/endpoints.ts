import { fetchFile } from './download';
import { api } from './http';
import type {
  Absence,
  Attachment,
  AppSetting,
  AttachmentsConfig,
  BugReport,
  BugReportStatus,
  Client,
  ClientAddress,
  CountrySetting,
  DeletedWithTask,
  EmailPayload,
  ExportDump,
  ImportSummary,
  Intervention,
  Issue,
  IssueTaskResult,
  LeaveDecision,
  LeaveRequest,
  LocalHoliday,
  Meeting,
  Milestone,
  NationalHolidays,
  NotificationItem,
  Offer,
  OfferLine,
  PermissionRow,
  Permit,
  Plant,
  Project,
  ProjectCounts,
  ProjectResource,
  ProjectUpdate,
  ReleaseNotesList,
  Resource,
  ResourceType,
  Revision,
  Slot,
  SlotEvaluation,
  SlotWriteResult,
  SystemVersion,
  Task,
  TaskComment,
  TaskFolder,
  Template,
  TimeLog,
  TimeLogWriteResult,
  TravelBlock,
  User,
  UpdateInfo,
  Warnings,
  CalculateDatesResult,
} from './types';

type Body = Record<string, unknown>;
type Deleted = { deleted: true };

export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ access_token: string; user: User }>('/auth/login', { email, password }),
  logout: () => api.post<{ logged_out: true }>('/auth/logout'),
  me: () => api.get<User>('/auth/me'),
  myPermissions: () => api.get<PermissionRow[]>('/auth/me/permissions'),
  changePassword: (current_password: string, new_password: string) =>
    api.put<{ access_token: string }>('/auth/change-password', { current_password, new_password }),
};

export const usersApi = {
  list: () => api.get<User[]>('/users'),
  create: (body: Body) => api.post<User>('/users', body),
  update: (id: number, body: Body) => api.put<User>(`/users/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/users/${id}`),
  resetPassword: (id: number, new_password: string) =>
    api.post<{ reset: true }>(`/users/${id}/reset-password`, { new_password }),
};

export const permissionsApi = {
  matrix: () => api.get<PermissionRow[]>('/permissions'),
  update: (permissions: PermissionRow[]) => api.put<PermissionRow[]>('/permissions', { permissions }),
};

export const resourceTypesApi = {
  list: () => api.get<ResourceType[]>('/resource-types'),
  create: (body: Body) => api.post<ResourceType>('/resource-types', body),
  update: (id: number, body: Body) => api.put<ResourceType>(`/resource-types/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/resource-types/${id}`),
};

export const clientsApi = {
  list: (q?: string) => api.get<Client[]>('/clients', q ? { q } : undefined),
  get: (id: number) => api.get<Client>(`/clients/${id}`),
  create: (body: Body) => api.post<Client>('/clients', body),
  update: (id: number, body: Body) => api.put<Client>(`/clients/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/clients/${id}`),
  addresses: (id: number) => api.get<ClientAddress[]>(`/clients/${id}/addresses`),
  createAddress: (id: number, body: Body) => api.post<ClientAddress>(`/clients/${id}/addresses`, body),
  updateAddress: (id: number, addressId: number, body: Body) =>
    api.put<ClientAddress>(`/clients/${id}/addresses/${addressId}`, body),
  removeAddress: (id: number, addressId: number) => api.del<Deleted>(`/clients/${id}/addresses/${addressId}`),
};

export const plantsApi = {
  list: (params?: { type?: string; client_id?: number }) => api.get<Plant[]>('/plants', params),
};

interface RangeParams {
  from?: string;
  to?: string;
}

export const resourcesApi = {
  list: (params?: { q?: string; hidden?: boolean; resource_type_id?: number }) =>
    api.get<Resource[]>('/resources', params),
  get: (id: number) => api.get<Resource>(`/resources/${id}`),
  create: (body: Body) => api.post<Resource>('/resources', body),
  update: (id: number, body: Body) => api.put<Resource>(`/resources/${id}`, body),
  order: (id: number, sort_order: number) => api.put<Resource>(`/resources/${id}/order`, { sort_order }),
  remove: (id: number) => api.del<Deleted>(`/resources/${id}`),
  absences: (id: number, range?: RangeParams) => api.get<Absence[]>(`/resources/${id}/absences`, { ...range }),
  createAbsence: (id: number, body: Body) => api.post<Absence>(`/resources/${id}/absences`, body),
  removeAbsence: (id: number, childId: number) => api.del<Deleted>(`/resources/${id}/absences/${childId}`),
  permits: (id: number, range?: RangeParams) => api.get<Permit[]>(`/resources/${id}/permits`, { ...range }),
  createPermit: (id: number, body: Body) => api.post<Permit>(`/resources/${id}/permits`, body),
  removePermit: (id: number, childId: number) => api.del<Deleted>(`/resources/${id}/permits/${childId}`),
  travelBlocks: (id: number, range?: RangeParams) =>
    api.get<TravelBlock[]>(`/resources/${id}/travel-blocks`, { ...range }),
  createTravelBlock: (id: number, body: Body) => api.post<TravelBlock>(`/resources/${id}/travel-blocks`, body),
  removeTravelBlock: (id: number, childId: number) =>
    api.del<Deleted>(`/resources/${id}/travel-blocks/${childId}`),
};

export const leaveRequestsApi = {
  list: (params?: { status?: string; resource_id?: number; from?: string; to?: string }) =>
    api.get<LeaveRequest[]>('/leave-requests', params),
  create: (body: Body) => api.post<LeaveRequest>('/leave-requests', body),
  remove: (id: number) => api.del<Deleted>(`/leave-requests/${id}`),
  approve: (id: number, admin_notes?: string) =>
    api.put<LeaveDecision>(`/leave-requests/${id}/approve`, admin_notes ? { admin_notes } : {}),
  reject: (id: number, admin_notes?: string) =>
    api.put<LeaveDecision>(`/leave-requests/${id}/reject`, admin_notes ? { admin_notes } : {}),
};

export const holidaysApi = {
  national: (year: number, country?: string) =>
    api.get<NationalHolidays>(`/holidays/national/${year}`, country ? { country } : undefined),
  local: (params?: { year?: number }) => api.get<LocalHoliday[]>('/holidays/local', params),
  createLocal: (body: Body) => api.post<LocalHoliday>('/holidays/local', body),
  updateLocal: (id: number, body: Body) => api.put<LocalHoliday>(`/holidays/local/${id}`, body),
  removeLocal: (id: number) => api.del<Deleted>(`/holidays/local/${id}`),
};

export const templatesApi = {
  list: () => api.get<Template[]>('/templates'),
  create: (body: Body) => api.post<Template>('/templates', body),
  update: (id: number, body: Body) => api.put<Template>(`/templates/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/templates/${id}`),
  apply: (id: number, body: Body) => api.post<Project>(`/templates/${id}/apply`, body),
};

export const projectsApi = {
  list: (params?: { client_id?: number; status?: string; q?: string }) => api.get<Project[]>('/projects', params),
  get: (id: number) => api.get<Project>(`/projects/${id}`),
  create: (body: Body) => api.post<Project>('/projects', body),
  update: (id: number, body: Body) => api.put<Project>(`/projects/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/projects/${id}`),
  copy: (id: number, body: Body) => api.post<Project>(`/projects/${id}/copy`, body),
  resources: (id: number) => api.get<ProjectResource[]>(`/projects/${id}/resources`),
  revisions: (id: number) => api.get<Revision[]>(`/projects/${id}/revisions`),
  createRevision: (id: number, body: Body) => api.post<Revision>(`/projects/${id}/revisions`, body),
  updateRevision: (id: number, childId: number, body: Body) =>
    api.put<Revision>(`/projects/${id}/revisions/${childId}`, body),
  removeRevision: (id: number, childId: number) => api.del<Deleted>(`/projects/${id}/revisions/${childId}`),
  milestones: (id: number) => api.get<Milestone[]>(`/projects/${id}/milestones`),
  createMilestone: (id: number, body: Body) => api.post<Milestone>(`/projects/${id}/milestones`, body),
  updateMilestone: (id: number, childId: number, body: Body) =>
    api.put<Milestone>(`/projects/${id}/milestones/${childId}`, body),
  removeMilestone: (id: number, childId: number) => api.del<Deleted>(`/projects/${id}/milestones/${childId}`),
  tasks: (id: number) => api.get<Task[]>(`/projects/${id}/tasks`),
  createTask: (id: number, body: Body) => api.post<Task>(`/projects/${id}/tasks`, body),
  folders: (id: number) => api.get<TaskFolder[]>(`/projects/${id}/folders`),
  createFolder: (id: number, body: Body) => api.post<TaskFolder>(`/projects/${id}/folders`, body),
  counts: (id: number) => api.get<ProjectCounts>(`/projects/${id}/counts`),
};

export const foldersApi = {
  update: (id: number, body: Body) => api.put<TaskFolder>(`/folders/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/folders/${id}`),
};

export interface TaskMoveBody {
  revision_id?: number | null;
  folder_id?: number | null;
  before_task_id?: number | null;
}

export interface TaskCopyTarget {
  name?: string;
  project_id?: number;
  revision_id?: number | null;
  folder_id?: number | null;
}

export const tasksApi = {
  get: (id: number) => api.get<Task>(`/tasks/${id}`),
  update: (id: number, body: Body) => api.put<Task>(`/tasks/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/tasks/${id}`),
  /** Duplica il task; con project_id/revision_id/folder_id lo incolla in un'altra destinazione. */
  copy: (id: number, target: TaskCopyTarget | string = {}) =>
    api.post<Task>(`/tasks/${id}/copy`, typeof target === 'string' ? { name: target } : target),
  order: (id: number, sort_order: number) => api.put<Task>(`/tasks/${id}/order`, { sort_order }),
  /** Riordina/sposta per trascinamento: revisione e cartella di destinazione (omesse = restano) e posizione. */
  move: (id: number, body: TaskMoveBody) => api.put<Task>(`/tasks/${id}/move`, body),
};

export const slotsApi = {
  list: (taskId: number) => api.get<Slot[]>(`/tasks/${taskId}/slots`),
  create: (taskId: number, body: Body) => api.post<SlotWriteResult>(`/tasks/${taskId}/slots`, body),
  update: (taskId: number, slotId: number, body: Body) =>
    api.put<SlotWriteResult>(`/tasks/${taskId}/slots/${slotId}`, body),
  remove: (taskId: number, slotId: number) => api.del<DeletedWithTask>(`/tasks/${taskId}/slots/${slotId}`),
  checkConflicts: (body: Body) => api.post<SlotEvaluation>('/utils/check-conflicts', body),
};

export const timeLogsApi = {
  list: (taskId: number) => api.get<TimeLog[]>(`/tasks/${taskId}/time-logs`),
  create: (taskId: number, body: Body) => api.post<TimeLogWriteResult>(`/tasks/${taskId}/time-logs`, body),
  update: (taskId: number, logId: number, body: Body) =>
    api.put<TimeLogWriteResult>(`/tasks/${taskId}/time-logs/${logId}`, body),
  remove: (taskId: number, logId: number) => api.del<DeletedWithTask>(`/tasks/${taskId}/time-logs/${logId}`),
};

export const interventionsApi = {
  list: (projectId: number) => api.get<Intervention[]>(`/projects/${projectId}/interventions`),
  create: (projectId: number, body: Body) => api.post<Intervention>(`/projects/${projectId}/interventions`, body),
  update: (projectId: number, id: number, body: Body) =>
    api.put<Intervention>(`/projects/${projectId}/interventions/${id}`, body),
  remove: (projectId: number, id: number) => api.del<Deleted>(`/projects/${projectId}/interventions/${id}`),
};

export const issuesApi = {
  list: (projectId: number) => api.get<Issue[]>(`/projects/${projectId}/issues`),
  create: (projectId: number, body: Body) => api.post<Issue>(`/projects/${projectId}/issues`, body),
  update: (projectId: number, id: number, body: Body) => api.put<Issue>(`/projects/${projectId}/issues/${id}`, body),
  remove: (projectId: number, id: number) => api.del<Deleted>(`/projects/${projectId}/issues/${id}`),
  createTask: (id: number, body: Body = {}) => api.post<IssueTaskResult>(`/issues/${id}/create-task`, body),
  linkTask: (id: number, task_id: number | null) => api.put<Issue>(`/issues/${id}/link-task`, { task_id }),
};

export const attachmentsApi = {
  list: (projectId: number, scope?: { taskId?: number; offerId?: number }) =>
    api.get<Attachment[]>(
      `/projects/${projectId}/attachments`,
      scope?.taskId || scope?.offerId ? { task_id: scope.taskId, offer_id: scope.offerId } : undefined,
    ),
  /** `body` è JSON oppure FormData (campi di testo + `file`) per caricare un file. */
  create: (projectId: number, body: Body | FormData) => api.post<Attachment>(`/projects/${projectId}/attachments`, body),
  update: (projectId: number, id: number, body: Body | FormData) =>
    api.put<Attachment>(`/projects/${projectId}/attachments/${id}`, body),
  /** Scarico autenticato del file conservato (`download_url` dell'allegato, relativo all'API). */
  download: (downloadUrl: string, fallbackName: string) => fetchFile(downloadUrl, {}, fallbackName),
  config: () => api.get<AttachmentsConfig>('/attachments/config'),
  remove: (projectId: number, id: number) => api.del<Deleted>(`/projects/${projectId}/attachments/${id}`),
};

export const utilsApi = {
  warnings: (params?: { from?: string; days?: number }) => api.get<Warnings>('/utils/warnings', params),
  calculateDates: (body: ({ project_id: number } | { task_id: number }) & { reset?: boolean }) =>
    api.post<CalculateDatesResult>('/utils/calculate-dates', body),
};

export const meetingsApi = {
  list: (projectId: number) => api.get<Meeting[]>('/meetings', { project_id: projectId }),
  /** Tutte le riunioni (collegate o meno a un progetto): usate dal calendario controlli. */
  listAll: () => api.get<Meeting[]>('/meetings'),
  create: (body: Body) => api.post<Meeting>('/meetings', body),
  update: (id: number, body: Body) => api.put<Meeting>(`/meetings/${id}`, body),
  remove: (id: number) => api.del<Deleted>(`/meetings/${id}`),
};

export const offersApi = {
  list: (projectId: number) => api.get<Offer[]>(`/projects/${projectId}/offers`),
  create: (projectId: number, body: Body) => api.post<Offer>(`/projects/${projectId}/offers`, body),
  update: (projectId: number, id: number, body: Body) => api.put<Offer>(`/projects/${projectId}/offers/${id}`, body),
  remove: (projectId: number, id: number) => api.del<Deleted>(`/projects/${projectId}/offers/${id}`),
  get: (id: number) => api.get<Offer>(`/offers/${id}`),
  copy: (id: number, title?: string) => api.post<Offer>(`/offers/${id}/copy`, title ? { title } : {}),
  createLine: (id: number, body: Body) => api.post<OfferLine>(`/offers/${id}/lines`, body),
  updateLine: (id: number, lineId: number, body: Body) => api.put<OfferLine>(`/offers/${id}/lines/${lineId}`, body),
  removeLine: (id: number, lineId: number) => api.del<Deleted>(`/offers/${id}/lines/${lineId}`),
};

export const projectUpdatesApi = {
  list: (projectId: number) => api.get<ProjectUpdate[]>(`/projects/${projectId}/updates`),
  create: (projectId: number, body: Body) => api.post<ProjectUpdate>(`/projects/${projectId}/updates`, body),
  update: (projectId: number, id: number, body: Body) =>
    api.put<ProjectUpdate>(`/projects/${projectId}/updates/${id}`, body),
  remove: (projectId: number, id: number) => api.del<Deleted>(`/projects/${projectId}/updates/${id}`),
};

export const commentsApi = {
  list: (taskId: number) => api.get<TaskComment[]>(`/tasks/${taskId}/comments`),
  create: (taskId: number, content: string) => api.post<TaskComment>(`/tasks/${taskId}/comments`, { content }),
  update: (id: number, content: string) => api.put<TaskComment>(`/comments/${id}`, { content }),
  remove: (id: number) => api.del<Deleted>(`/comments/${id}`),
};

export const notificationsApi = {
  list: (params?: { unread?: boolean; limit?: number; offset?: number }) =>
    api.get<NotificationItem[]>('/notifications', params),
  markRead: (id: number) => api.put<NotificationItem>(`/notifications/${id}/read`),
  markAllRead: () => api.put<{ updated: number }>('/notifications/read-all'),
};

export const bugReportsApi = {
  /** `body` è JSON oppure FormData (campi di testo + `file`) con lo screenshot facoltativo. */
  create: (body: Body | FormData) => api.post<BugReport>('/bug-reports', body),
  list: (status?: BugReportStatus) => api.get<BugReport[]>('/bug-reports', status ? { status } : undefined),
  get: (id: number) => api.get<BugReport>(`/bug-reports/${id}`),
  setStatus: (id: number, status: BugReportStatus) => api.put<BugReport>(`/bug-reports/${id}`, { status }),
  remove: (id: number) => api.del<Deleted>(`/bug-reports/${id}`),
  /** Scarico autenticato dello screenshot (`screenshot_url` della segnalazione, relativo all'API). */
  screenshot: (screenshotUrl: string, fallbackName: string) => fetchFile(screenshotUrl, {}, fallbackName),
};

export const settingsApi = {
  getDefaultCountry: () => api.get<CountrySetting>('/settings/default_country'),
  setDefaultCountry: (value: string) => api.put<CountrySetting>('/settings/default_country', { value }),
  get: <T>(key: string) => api.get<AppSetting<T>>(`/settings/${key}`),
  set: <T>(key: string, value: T) => api.put<AppSetting<T>>(`/settings/${key}`, { value }),
};

export type ReportKind = 'projects' | 'tasks' | 'resources';

/** Parametri dei report: `sections` è un elenco separato da virgole; from/to solo per le risorse. */
export interface ReportParams {
  sections: string;
  lang: string;
  from?: string;
  to?: string;
}

export const exportsApi = {
  email: (kind: ReportKind, id: number, params: ReportParams) =>
    api.get<EmailPayload>(`/${kind}/${id}/export/email`, { ...params }),
  pdf: (kind: ReportKind, id: number, params: ReportParams) =>
    fetchFile(`/${kind}/${id}/export/pdf`, { ...params }, `${kind.slice(0, -1)}-${id}.pdf`),
  projectMarkdown: (id: number, params: ReportParams) =>
    fetchFile(`/projects/${id}/export/markdown`, { ...params }, `project-${id}.md`),
  slots: (format: 'csv' | 'xlsx', params: { resource_id?: number; project_id?: number; from?: string; to?: string }) =>
    fetchFile('/slots/export', { format, ...params }, `allocation-slots.${format}`),
  dump: () => api.get<ExportDump>('/export'),
  import: (dump: unknown) => api.post<{ imported: ImportSummary }>('/import', dump),
};

export const systemApi = {
  version: () => api.get<SystemVersion>('/system/version'),
  releaseNotes: (limit = 10) => api.get<ReleaseNotesList>('/system/release-notes', { limit }),
  update: (refresh = false) => api.get<UpdateInfo>('/system/update', refresh ? { refresh: true } : undefined),
  startUpdate: (targetVersion: string) =>
    api.post<{ id: string; target_version: string }>('/system/update', { target_version: targetVersion }),
};
