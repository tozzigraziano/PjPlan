import type {
  Absence,
  AllocationSlot,
  Attachment,
  Client,
  ClientAddress,
  ClientIssue,
  LeaveRequest,
  LocalHoliday,
  Meeting,
  MeetingResource,
  Milestone,
  Notification,
  Offer,
  OfferLine,
  Permit,
  Plant,
  Project,
  ProjectIntervention,
  ProjectRevision,
  ProjectUpdate,
  Resource,
  ResourceTravelBlock,
  ResourceType,
  RolePermission,
  Task,
  TaskComment,
  Template,
  TimeLog,
  User,
} from '@prisma/client';
import { formatTime, toISODate } from './dates';
import { resourceTypeKey } from './permissions';
import { computeAllocation, computeExcess, round2 } from './progress';

const day = (value: Date | null): string | null => (value ? toISODate(value) : null);
const time = (value: Date | null): string | null => (value ? formatTime(value) : null);

// L'API espone i nomi snake_case della specifica (sezione 7); password_hash non viene mai serializzato.
export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    resource_id: user.resourceId,
    is_active: user.isActive,
    failed_attempts: user.failedAttempts,
    locked_until: user.lockedUntil,
    last_login: user.lastLogin,
    created_at: user.createdAt,
    updated_at: user.updatedAt,
  };
}

export function serializeResourceType(type: ResourceType) {
  return {
    id: type.id,
    name: type.name,
    color: type.color,
    description: type.description,
    permission_key: resourceTypeKey(type.id),
    created_at: type.createdAt,
    updated_at: type.updatedAt,
  };
}

export type PermissionRow = Pick<
  RolePermission,
  'role' | 'resourceKey' | 'canRead' | 'canCreate' | 'canUpdate' | 'canDelete' | 'canApprove' | 'canExport' | 'dataScope'
>;

export function serializePermission(row: PermissionRow) {
  return {
    role: row.role,
    resource_key: row.resourceKey,
    can_read: row.canRead,
    can_create: row.canCreate,
    can_update: row.canUpdate,
    can_delete: row.canDelete,
    can_approve: row.canApprove,
    can_export: row.canExport,
    data_scope: row.dataScope,
  };
}

export function serializeClient(client: Client) {
  return {
    id: client.id,
    name: client.name,
    contacts: client.contacts,
    notes: client.notes,
    created_at: client.createdAt,
    updated_at: client.updatedAt,
  };
}

export function serializeClientAddress(address: ClientAddress) {
  return {
    id: address.id,
    client_id: address.clientId,
    label: address.label,
    address: address.address,
    city: address.city,
    postal_code: address.postalCode,
    province: address.province,
    country: address.country,
    lat: address.lat,
    lng: address.lng,
    notes: address.notes,
    created_at: address.createdAt,
    updated_at: address.updatedAt,
  };
}

export function serializePlant(plant: Plant) {
  return {
    id: plant.id,
    type: plant.type,
    client_id: plant.clientId,
    name: plant.name,
    address: plant.address,
    lat: plant.lat,
    lng: plant.lng,
    notes: plant.notes,
    created_at: plant.createdAt,
    updated_at: plant.updatedAt,
  };
}

export function serializeResource(resource: Resource) {
  return {
    id: resource.id,
    first_name: resource.firstName,
    last_name: resource.lastName,
    resource_type_id: resource.resourceTypeId,
    role_label: resource.roleLabel,
    email: resource.email,
    department: resource.department,
    color: resource.color,
    icon: resource.icon,
    hidden: resource.hidden,
    sort_order: resource.sortOrder,
    hours_per_day: resource.hoursPerDay,
    working_days: resource.workingDays,
    created_at: resource.createdAt,
    updated_at: resource.updatedAt,
  };
}

export function serializeAbsence(absence: Absence) {
  return {
    id: absence.id,
    resource_id: absence.resourceId,
    start_date: day(absence.startDate),
    end_date: day(absence.endDate),
    type: absence.type,
    approved: absence.approved,
    requested_by: absence.requestedBy,
    approved_by: absence.approvedBy,
    notes: absence.notes,
    created_at: absence.createdAt,
    updated_at: absence.updatedAt,
  };
}

export function serializePermit(permit: Permit) {
  return {
    id: permit.id,
    resource_id: permit.resourceId,
    date: day(permit.date),
    start_time: time(permit.startTime),
    end_time: time(permit.endTime),
    approved: permit.approved,
    requested_by: permit.requestedBy,
    approved_by: permit.approvedBy,
    notes: permit.notes,
    created_at: permit.createdAt,
    updated_at: permit.updatedAt,
  };
}

export function serializeTravelBlock(block: ResourceTravelBlock) {
  return {
    id: block.id,
    resource_id: block.resourceId,
    start_date: day(block.startDate),
    end_date: day(block.endDate),
    notes: block.notes,
    created_at: block.createdAt,
    updated_at: block.updatedAt,
  };
}

export function serializeLeaveRequest(request: LeaveRequest) {
  return {
    id: request.id,
    resource_id: request.resourceId,
    requested_by: request.requestedBy,
    type: request.type,
    start_date: day(request.startDate),
    end_date: day(request.endDate),
    start_time: time(request.startTime),
    end_time: time(request.endTime),
    status: request.status,
    notes: request.notes,
    admin_notes: request.adminNotes,
    created_at: request.createdAt,
    updated_at: request.updatedAt,
  };
}

export function serializeLocalHoliday(holiday: LocalHoliday) {
  return {
    id: holiday.id,
    country_code: holiday.countryCode,
    plant_id: holiday.plantId,
    date: day(holiday.date),
    name: holiday.name,
    created_at: holiday.createdAt,
    updated_at: holiday.updatedAt,
  };
}

export function serializeTemplate(template: Template) {
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    tasks: template.tasks,
    milestones: template.milestones,
    created_at: template.createdAt,
    updated_at: template.updatedAt,
  };
}

/** Valori calcolati del progetto: ore (somme sui task) e date (min/max di task e milestone). */
export interface ProjectHours {
  plannedHours: number;
  loggedHours: number;
  remainingHours: number;
  startDate: Date | null;
  endDate: Date | null;
}

export const EMPTY_PROJECT_HOURS: ProjectHours = {
  plannedHours: 0,
  loggedHours: 0,
  remainingHours: 0,
  startDate: null,
  endDate: null,
};

/**
 * planned_hours (e le altre ore) del progetto non sono colonne: sono somme calcolate sui task.
 * Anche start_date/end_date sono calcolate (le colonne legacy di projects non sono più scritte né lette).
 */
export function serializeProject(project: Project, hours: ProjectHours = EMPTY_PROJECT_HOURS) {
  return {
    id: project.id,
    client_id: project.clientId,
    project_manager_id: project.projectManagerId,
    name: project.name,
    description: project.description,
    code: project.code,
    client_code: project.clientCode,
    start_date: day(hours.startDate),
    end_date: day(hours.endDate),
    status: project.status,
    notes: project.notes,
    general_info: project.generalInfo,
    sort_order: project.sortOrder,
    planned_hours: round2(hours.plannedHours),
    logged_hours: round2(hours.loggedHours),
    remaining_hours: round2(hours.remainingHours),
    created_at: project.createdAt,
    updated_at: project.updatedAt,
  };
}

export function serializeRevision(revision: ProjectRevision) {
  return {
    id: revision.id,
    project_id: revision.projectId,
    code: revision.code,
    title: revision.title,
    notes: revision.notes,
    status: revision.status,
    created_at: revision.createdAt,
    updated_at: revision.updatedAt,
  };
}

export function serializeMilestone(milestone: Milestone) {
  return {
    id: milestone.id,
    project_id: milestone.projectId,
    name: milestone.name,
    date: day(milestone.date),
    notes: milestone.notes,
    completed: milestone.completed,
    created_at: milestone.createdAt,
    updated_at: milestone.updatedAt,
  };
}

/**
 * Task con i campi calcolati per le tre barre visive (pianificate, assegnate, consuntivate) e i collegamenti
 * (start_linked_to_ids = predecessori, end_linked_to_ids = successori).
 */
export function serializeTask(
  task: Task,
  allocatedHours: number,
  links: { start: number[]; end: number[] } = { start: [], end: [] },
) {
  return {
    id: task.id,
    project_id: task.projectId,
    revision_id: task.revisionId,
    folder_id: task.folderId,
    task_owner_id: task.taskOwnerId,
    name: task.name,
    description: task.description,
    start_date: day(task.startDate),
    due_date: day(task.dueDate),
    time_slot_start: time(task.timeSlotStart),
    time_slot_end: time(task.timeSlotEnd),
    planned_hours: task.plannedHours,
    logged_hours: task.loggedHours,
    remaining_hours: task.remainingHours,
    completion_pct: task.completionPct,
    ...computeAllocation(task.plannedHours, allocatedHours),
    ...computeExcess(task.plannedHours, task.loggedHours),
    status: task.status,
    location_type: task.locationType,
    address_id: task.addressId,
    plant_id: task.plantId,
    flexible_date: task.flexibleDate,
    saturday_work: task.saturdayWork,
    sunday_work: task.sundayWork,
    holiday_work: task.holidayWork,
    annotation: task.annotation,
    notes: task.notes,
    linked_milestone_id: task.linkedMilestoneId,
    start_linked_to_ids: links.start,
    end_linked_to_ids: links.end,
    sort_order: task.sortOrder,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
  };
}

export function serializeSlot(slot: AllocationSlot) {
  return {
    id: slot.id,
    task_id: slot.taskId,
    resource_id: slot.resourceId,
    start_date: day(slot.startDate),
    end_date: day(slot.endDate),
    allocated_hours: slot.allocatedHours,
    load_pct: slot.loadPct,
    overtime_hours_per_day: slot.overtimeHoursPerDay,
    allow_saturday: slot.allowSaturday,
    allow_sunday: slot.allowSunday,
    allow_holidays: slot.allowHolidays,
    notes: slot.notes,
    created_at: slot.createdAt,
    updated_at: slot.updatedAt,
  };
}

export function serializeTimeLog(log: TimeLog) {
  return {
    id: log.id,
    task_id: log.taskId,
    resource_id: log.resourceId,
    slot_id: log.slotId,
    date: day(log.date),
    hours: log.hours,
    notes: log.notes,
    created_by: log.createdBy,
    created_at: log.createdAt,
    updated_at: log.updatedAt,
  };
}

export function serializeIntervention(item: ProjectIntervention) {
  return {
    id: item.id,
    project_id: item.projectId,
    resource_id: item.resourceId,
    date: day(item.date),
    description: item.description,
    hours: item.hours,
    notes: item.notes,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

export function serializeIssue(issue: ClientIssue) {
  return {
    id: issue.id,
    project_id: issue.projectId,
    title: issue.title,
    description: issue.description,
    source: issue.source,
    severity: issue.severity,
    status: issue.status === 'in_corso' ? 'in-corso' : issue.status,
    assigned_to_user_id: issue.assignedToUserId,
    linked_task_id: issue.linkedTaskId,
    due_date: day(issue.dueDate),
    created_at: issue.createdAt,
    updated_at: issue.updatedAt,
  };
}

export function serializeAttachment(attachment: Attachment) {
  return {
    id: attachment.id,
    project_id: attachment.projectId,
    task_id: attachment.taskId,
    offer_id: attachment.offerId,
    title: attachment.title,
    file_name: attachment.fileName,
    file_url: attachment.fileUrl,
    // File conservato dal server: dimensione e percorso (relativo all'API) del download autenticato
    stored: attachment.storedPath !== null,
    size_bytes: attachment.sizeBytes,
    download_url:
      attachment.storedPath !== null && attachment.projectId !== null
        ? `/projects/${attachment.projectId}/attachments/${attachment.id}/content`
        : null,
    notes: attachment.notes,
    uploaded_by: attachment.uploadedBy,
    created_at: attachment.createdAt,
    updated_at: attachment.updatedAt,
  };
}

export function serializeProjectUpdate(update: ProjectUpdate) {
  return {
    id: update.id,
    project_id: update.projectId,
    author_id: update.authorId,
    title: update.title,
    content: update.content,
    created_at: update.createdAt,
    updated_at: update.updatedAt,
  };
}

export function serializeOfferLine(line: OfferLine) {
  return {
    id: line.id,
    offer_id: line.offerId,
    phase: line.phase,
    estimated_hours: line.estimatedHours,
    unit_cost: line.unitCost.toNumber(),
    sort_order: line.sortOrder,
    notes: line.notes,
    created_at: line.createdAt,
    updated_at: line.updatedAt,
  };
}

/** Totali dell'offerta: ore stimate e costo (somma di estimated_hours × unit_cost delle righe). */
export function serializeOffer(offer: Offer, lines: OfferLine[]) {
  return {
    id: offer.id,
    project_id: offer.projectId,
    title: offer.title,
    code: offer.code,
    status: offer.status === 'in_corso' ? 'in-corso' : offer.status,
    execution_start: day(offer.executionStart),
    execution_end: day(offer.executionEnd),
    notes: offer.notes,
    total_hours: round2(lines.reduce((sum, line) => sum + line.estimatedHours, 0)),
    total_cost: round2(lines.reduce((sum, line) => sum + line.estimatedHours * line.unitCost.toNumber(), 0)),
    lines: lines.map(serializeOfferLine),
    created_at: offer.createdAt,
    updated_at: offer.updatedAt,
  };
}

export function serializeMeeting(meeting: Meeting & { participants: Pick<MeetingResource, 'resourceId'>[] }) {
  return {
    id: meeting.id,
    project_id: meeting.projectId,
    title: meeting.title,
    date: day(meeting.date),
    start_time: time(meeting.startTime),
    end_time: time(meeting.endTime),
    recurrent: meeting.recurrent,
    day_of_week: meeting.dayOfWeek,
    agenda: meeting.agenda,
    minutes: meeting.minutes,
    notes: meeting.notes,
    resource_ids: meeting.participants.map((p) => p.resourceId).sort((a, b) => a - b),
    created_at: meeting.createdAt,
    updated_at: meeting.updatedAt,
  };
}

export function serializeComment(
  comment: TaskComment & {
    author: Pick<User, 'id' | 'email'>;
    mentions: { user: Pick<User, 'id' | 'email'> }[];
  },
) {
  return {
    id: comment.id,
    task_id: comment.taskId,
    author_id: comment.authorId,
    author_email: comment.author.email,
    content: comment.content,
    mentions: comment.mentions
      .map((mention) => ({ user_id: mention.user.id, email: mention.user.email }))
      .sort((a, b) => a.user_id - b.user_id),
    created_at: comment.createdAt,
    updated_at: comment.updatedAt,
  };
}

export function serializeNotification(notification: Notification) {
  return {
    id: notification.id,
    user_id: notification.userId,
    type: notification.type,
    message: notification.message,
    link: notification.link,
    is_read: notification.isRead,
    created_at: notification.createdAt,
  };
}
