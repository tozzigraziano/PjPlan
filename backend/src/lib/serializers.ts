import type {
  Absence,
  AllocationSlot,
  Client,
  ClientAddress,
  LeaveRequest,
  LocalHoliday,
  Milestone,
  Permit,
  Plant,
  Project,
  ProjectRevision,
  Resource,
  ResourceTravelBlock,
  ResourceType,
  RolePermission,
  Task,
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

export interface ProjectHours {
  plannedHours: number;
  loggedHours: number;
  remainingHours: number;
}

export const EMPTY_PROJECT_HOURS: ProjectHours = { plannedHours: 0, loggedHours: 0, remainingHours: 0 };

/** planned_hours (e le altre ore) del progetto non sono colonne: sono somme calcolate sui task. */
export function serializeProject(project: Project, hours: ProjectHours = EMPTY_PROJECT_HOURS) {
  return {
    id: project.id,
    client_id: project.clientId,
    project_manager_id: project.projectManagerId,
    name: project.name,
    description: project.description,
    code: project.code,
    start_date: day(project.startDate),
    end_date: day(project.endDate),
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

/** Task con i campi calcolati per le tre barre visive (pianificate, assegnate, consuntivate). */
export function serializeTask(task: Task, allocatedHours: number) {
  return {
    id: task.id,
    project_id: task.projectId,
    revision_id: task.revisionId,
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
    start_linked_to: task.startLinkedTo,
    end_linked_to: task.endLinkedTo,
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
