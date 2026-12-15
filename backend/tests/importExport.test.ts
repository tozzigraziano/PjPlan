import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp, createResource, createResourceType, loginAs, prisma, resetDb, USERS } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

/** Archivio con (quasi) tutte le entità esportabili, creato direttamente nel DB. */
async function seedArchive() {
  const pm = await user(USERS.project_manager);
  const admin = await user(USERS.admin);
  const type = await createResourceType('Elettricista');
  const resource = await prisma.resource.create({
    data: {
      firstName: 'Mario',
      lastName: 'Rossi',
      resourceTypeId: type.id,
      roleLabel: 'Capo squadra',
      workingDays: [1, 2, 3, 4, 5, 6],
      absences: { create: { startDate: new Date('2027-08-02'), endDate: new Date('2027-08-06'), type: 'ferie', approved: true, approvedBy: admin.id } },
      permits: { create: { date: new Date('2027-03-02'), startTime: new Date('1970-01-01T09:00:00Z'), endTime: new Date('1970-01-01T10:00:00Z'), approved: true } },
      travelBlocks: { create: { startDate: new Date('2027-03-10'), endDate: new Date('2027-03-12'), notes: 'visita medica' } },
    },
  });
  const client = await prisma.client.create({ data: { name: 'ACME', contacts: { email: 'info@acme.it' } } });
  const address = await prisma.clientAddress.create({ data: { clientId: client.id, address: 'Via Roma 1', city: 'Milano', lat: 45.46, lng: 9.19 } });
  const plant = await prisma.plant.create({ data: { type: 'cliente', clientId: client.id, name: 'Stabilimento Nord' } });
  await prisma.localHoliday.create({ data: { plantId: plant.id, date: new Date('2027-05-05'), name: 'Festa patronale' } });
  await prisma.template.create({ data: { name: 'Base', tasks: [{ name: 'Task modello', planned_hours: 4 }], milestones: [{ name: 'Fine', offset_days: 10 }] } });
  await prisma.setting.create({ data: { key: 'default_country', value: 'IT' } });

  const project = await prisma.project.create({
    data: { name: 'Impianto', code: 'IMP', clientId: client.id, projectManagerId: pm.id, generalInfo: '# Info', startDate: new Date('2027-03-01') },
  });
  const revision = await prisma.projectRevision.create({ data: { projectId: project.id, code: 'A', title: 'Rev A' } });
  const milestone = await prisma.milestone.create({ data: { projectId: project.id, name: 'Consegna', date: new Date('2027-06-01') } });
  const first = await prisma.task.create({
    data: { projectId: project.id, revisionId: revision.id, name: 'Cablaggio', plannedHours: 20, loggedHours: 5, remainingHours: 15, completionPct: 25, status: 'in_progress', locationType: 'cliente', addressId: address.id, plantId: plant.id, linkedMilestoneId: milestone.id, taskOwnerId: pm.id, dueDate: new Date('2027-04-01') },
  });
  const second = await prisma.task.create({
    data: { projectId: project.id, name: 'Collaudo', plannedHours: 8, remainingHours: 8, startLinkedTo: first.id, endLinkedTo: first.id, sortOrder: 1 },
  });
  const slot = await prisma.allocationSlot.create({
    data: { taskId: first.id, resourceId: resource.id, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-05'), allocatedHours: 20, loadPct: 50, allowSaturday: true, notes: 'turno A' },
  });
  await prisma.timeLog.create({ data: { taskId: first.id, resourceId: resource.id, slotId: slot.id, date: new Date('2027-03-01'), hours: 5, createdBy: pm.id } });
  const comment = await prisma.taskComment.create({ data: { taskId: first.id, authorId: admin.id, content: 'Ciao @pm' } });
  await prisma.commentMention.create({ data: { commentId: comment.id, userId: pm.id } });
  await prisma.projectIntervention.create({ data: { projectId: project.id, resourceId: resource.id, date: new Date('2027-03-03'), description: 'Sopralluogo', hours: 2 } });
  await prisma.clientIssue.create({
    data: { projectId: project.id, title: 'Perdita', severity: 'alta', status: 'in_corso', assignedToUserId: pm.id, linkedTaskId: second.id, dueDate: new Date('2027-05-01') },
  });
  await prisma.attachment.create({ data: { projectId: project.id, taskId: first.id, title: 'Schema', fileUrl: 'https://example.com/s.pdf', uploadedBy: admin.id } });
  const offer = await prisma.offer.create({
    data: {
      projectId: project.id,
      title: 'Offerta',
      code: 'OFF-1',
      status: 'accettata',
      executionStart: new Date('2027-03-01'),
      executionEnd: new Date('2027-03-12'),
      notes: '**Condizioni**',
    },
  });
  await prisma.attachment.create({ data: { projectId: project.id, offerId: offer.id, title: 'Preventivo', fileUrl: 'https://example.com/o.pdf', uploadedBy: admin.id } });
  await prisma.offerLine.createMany({
    data: [
      { offerId: offer.id, phase: 'Progetto', estimatedHours: 10, unitCost: 50.5, sortOrder: 0 },
      { offerId: offer.id, phase: 'Posa', estimatedHours: 20, unitCost: 40, sortOrder: 1 },
    ],
  });
  await prisma.projectUpdate.create({ data: { projectId: project.id, authorId: pm.id, title: 'Avanzamento', content: 'ok' } });
  const meeting = await prisma.meeting.create({ data: { projectId: project.id, title: 'Kick-off', date: new Date('2027-03-01'), minutes: '# Verbale' } });
  await prisma.meetingResource.create({ data: { meetingId: meeting.id, resourceId: resource.id } });
  await prisma.meeting.create({ data: { title: 'Generale', date: new Date('2027-03-02'), recurrent: true, dayOfWeek: 2 } });
}

const strip = (dump: { exported_at: string }) => ({ ...dump, exported_at: undefined });

describe('JSON export', () => {
  it('requires the import_export permission', async () => {
    expect((await request(app).get('/api/v1/export')).status).toBe(401);
    for (const role of ['project_manager', 'resource'] as const) {
      const { auth } = await loginAs(app, role);
      expect((await request(app).get('/api/v1/export').set(auth)).status).toBe(403);
      expect((await request(app).post('/api/v1/import').set(auth).send({})).status).toBe(403);
    }
  });

  it('exports the entities without password hashes, tokens or secrets', async () => {
    await seedArchive();
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/export').set(auth);
    expect(res.status).toBe(200);
    const dump = res.body.data;
    expect(dump).toMatchObject({ format: 'pjplan-export', version: 1 });
    expect(dump.projects).toHaveLength(1);
    expect(dump.projects[0].tasks).toHaveLength(2);
    expect(dump.projects[0].tasks[0].slots).toHaveLength(1);
    expect(dump.projects[0].tasks[0].time_logs).toHaveLength(1);
    expect(dump.projects[0]).toMatchObject({ project_manager_email: USERS.project_manager });
    expect(dump.resources[0].absences).toHaveLength(1);
    expect(dump.clients[0].addresses).toHaveLength(1);

    const raw = JSON.stringify(dump);
    expect(raw).not.toMatch(/password|token|\$2[aby]\$|secret/i);
    expect(dump).not.toHaveProperty('users');
    expect(dump).not.toHaveProperty('role_permissions');
    expect(await prisma.refreshToken.count()).toBeGreaterThan(0);
  });

  it('round-trips into a clean database: the re-exported dump is identical', async () => {
    await seedArchive();
    const { auth } = await loginAs(app, 'admin');
    const before = (await request(app).get('/api/v1/export').set(auth)).body.data;

    await resetDb();
    const { auth: freshAuth } = await loginAs(app, 'admin');
    const imported = await request(app).post('/api/v1/import').set(freshAuth).send(before);
    expect(imported.status).toBe(201);
    expect(imported.body.data.imported).toMatchObject({
      resource_types: 1,
      resources: 1,
      clients: 1,
      client_addresses: 1,
      plants: 1,
      projects: 1,
      tasks: 2,
      slots: 1,
      time_logs: 1,
      comments: 1,
      offers: 1,
      offer_lines: 2,
      meetings: 2,
      settings: 1,
    });

    const after = (await request(app).get('/api/v1/export').set(freshAuth)).body.data;
    expect(strip(after)).toEqual(strip(before));
    expect(after.projects[0].offers[0]).toMatchObject({ code: 'OFF-1', status: 'accettata', execution_start: '2027-03-01', execution_end: '2027-03-12' });
    expect(after.projects[0].offers[0].attachments).toHaveLength(1);
    expect(after.projects[0].attachments).toHaveLength(1);
    // i riferimenti sono stati rimappati e il consuntivo è ricalcolato dai time_logs importati
    const task = await prisma.task.findFirstOrThrow({ where: { name: 'Cablaggio' }, include: { allocationSlots: true, timeLogs: true } });
    expect(task).toMatchObject({ loggedHours: 5, remainingHours: 15, completionPct: 25 });
    expect(task.timeLogs[0].slotId).toBe(task.allocationSlots[0].id);
    const pm = await user(USERS.project_manager);
    expect(await prisma.commentMention.count({ where: { userId: pm.id } })).toBe(1);
    // il nuovo tipo risorsa è subito configurabile nella matrice permessi
    const typeRow = await prisma.resourceType.findFirstOrThrow({ where: { name: 'Elettricista' } });
    expect(await prisma.rolePermission.count({ where: { resourceKey: `resource_type:${typeRow.id}` } })).toBe(4);
  });

  it('creates new records on every import (ids remapped, no merge) and reuses resource types by name', async () => {
    await seedArchive();
    const { auth } = await loginAs(app, 'admin');
    const dump = (await request(app).get('/api/v1/export').set(auth)).body.data;
    // il codice progetto è univoco: reimportare lo stesso file fallisce per intero
    const clash = await request(app).post('/api/v1/import').set(auth).send(dump);
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('PROJECT_CODE_EXISTS');
    expect(clash.body.error.message).toContain('IMP');
    expect(await prisma.project.count()).toBe(1);
    expect(await prisma.resource.count()).toBe(1);

    dump.projects[0].code = 'IMP-2';
    const again = await request(app).post('/api/v1/import').set(auth).send(dump);
    expect(again.status).toBe(201);
    expect(await prisma.project.count()).toBe(2);
    expect(await prisma.resource.count()).toBe(2);
    expect(await prisma.resourceType.count()).toBe(1);
    expect(again.body.data.imported).toMatchObject({ settings_skipped: 1 });
    expect(again.body.data.imported.resource_types).toBeUndefined();
  });

  it('maps unknown user emails to null/importer and accepts bodies larger than the default JSON limit', async () => {
    const { auth } = await loginAs(app, 'admin');
    const admin = await user(USERS.admin);
    const notes = 'x'.repeat(150_000);
    const res = await request(app)
      .post('/api/v1/import')
      .set(auth)
      .send({
        format: 'pjplan-export',
        version: 1,
        projects: [
          {
            id: 1,
            name: 'Grande',
            project_manager_email: 'sconosciuto@example.com',
            notes,
            updates: [{ author_email: 'sconosciuto@example.com', title: 'U' }],
          },
        ],
      });
    expect(res.status).toBe(201);
    const project = await prisma.project.findFirstOrThrow({ include: { updates: true } });
    expect(project.projectManagerId).toBeNull();
    expect(project.notes).toHaveLength(150_000);
    expect(project.updates[0].authorId).toBe(admin.id);
  });

  it('rejects malformed input and rolls back everything on a dangling reference', async () => {
    const { auth } = await loginAs(app, 'admin');
    const post = (body: unknown) => request(app).post('/api/v1/import').set(auth).send(body as object);

    expect((await post({ version: 1 })).body.error.code).toBe('INVALID_FORMAT');
    expect((await post({ format: 'pjplan-export', version: 2 })).body.error.code).toBe('UNSUPPORTED_FORMAT_VERSION');
    expect((await post([1, 2])).status).toBe(400);
    const badDate = await post({ format: 'pjplan-export', version: 1, projects: [{ id: 1, name: 'P', start_date: '2027-13-45' }] });
    expect(badDate.status).toBe(400);
    expect(badDate.body.error.code).toBe('VALIDATION_ERROR');
    const badRange = await post({
      format: 'pjplan-export',
      version: 1,
      resources: [{ id: 1, resource_type_id: 1, first_name: 'A', last_name: 'B', travel_blocks: [{ start_date: '2027-03-05', end_date: '2027-03-01' }] }],
      resource_types: [{ id: 1, name: 'T' }],
    });
    expect(badRange.status).toBe(400);

    // il progetto viene creato prima che lo slot con risorsa inesistente faccia fallire l'import: nulla deve restare
    const dangling = await post({
      format: 'pjplan-export',
      version: 1,
      projects: [{ id: 1, name: 'P', tasks: [{ id: 1, name: 'T', slots: [{ id: 1, resource_id: 99, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 8 }] }] }],
    });
    expect(dangling.status).toBe(422);
    expect(dangling.body.error.code).toBe('INVALID_IMPORT_REFERENCE');
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.task.count()).toBe(0);

    const duplicate = await post({
      format: 'pjplan-export',
      version: 1,
      projects: [
        { id: 1, name: 'A' },
        { id: 1, name: 'B' },
      ],
    });
    expect(duplicate.body.error.code).toBe('DUPLICATE_IMPORT_ID');
    expect(await prisma.project.count()).toBe(0);
  });
});

describe('GET /utils/warnings', () => {
  // 2030-01-07 è lunedì; risorsa con tutti i giorni lavorativi e slot che ignorano le festività: nessuna dipendenza dal calendario
  async function warningsFixture() {
    const type = await createResourceType();
    const resource = await prisma.resource.create({
      data: { firstName: 'Mario', lastName: 'Rossi', resourceTypeId: type.id, workingDays: [0, 1, 2, 3, 4, 5, 6] },
    });
    const project = await prisma.project.create({ data: { name: 'Aperto' } });
    const closed = await prisma.project.create({ data: { name: 'Chiuso', status: 'closed' } });
    const mk = (data: Record<string, unknown>) => prisma.task.create({ data: { projectId: project.id, ...data } as never });
    const soon = await mk({ name: 'In scadenza', dueDate: new Date('2030-01-10'), plannedHours: 10, remainingHours: 5 });
    await mk({ name: 'Scaduta', dueDate: new Date('2030-01-03'), plannedHours: 10, remainingHours: 10 });
    await mk({ name: 'Lontana', dueDate: new Date('2030-03-01'), plannedHours: 10, remainingHours: 10 });
    await mk({ name: 'Senza ore', dueDate: new Date('2030-01-09'), plannedHours: 10, remainingHours: 0 });
    await mk({ name: 'Completata', dueDate: new Date('2030-01-09'), status: 'completed', plannedHours: 10, remainingHours: 0 });
    const over = await mk({ name: 'Sforata', plannedHours: 5, loggedHours: 8, remainingHours: 0 });
    await prisma.task.create({ data: { projectId: closed.id, name: 'Di progetto chiuso', dueDate: new Date('2030-01-09'), plannedHours: 1, remainingHours: 1 } });
    const customer = await mk({ name: 'Dal cliente', locationType: 'cliente', plannedHours: 16, remainingHours: 16 });

    const slot = (taskId: number, hours: number) =>
      prisma.allocationSlot.create({
        data: { taskId, resourceId: resource.id, startDate: new Date('2030-01-08'), endDate: new Date('2030-01-09'), allocatedHours: hours, allowHolidays: true },
      });
    const s1 = await slot(soon.id, 16);
    const s2 = await slot(over.id, 16);
    const travel = await slot(customer.id, 4);
    await prisma.resourceTravelBlock.create({ data: { resourceId: resource.id, startDate: new Date('2030-01-09'), endDate: new Date('2030-01-09') } });
    return { resource, soon, s1, s2, travel, customer };
  }

  it('aggregates deadlines, over-planned tasks, slot conflicts and travel conflicts', async () => {
    const { resource, s1, s2, travel, customer } = await warningsFixture();
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/utils/warnings?from=2030-01-07&days=14').set(auth);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toMatchObject({ from: '2030-01-07', to: '2030-01-21', days: 14 });
    expect(typeof data.generated_at).toBe('string');

    expect(data.imminent_deadlines.map((d: { task_name: string }) => d.task_name)).toEqual(['Scaduta', 'In scadenza']);
    expect(data.imminent_deadlines[0]).toMatchObject({ due_date: '2030-01-03', days_left: -4, overdue: true, remaining_hours: 10, project_name: 'Aperto' });
    expect(data.imminent_deadlines[1]).toMatchObject({ due_date: '2030-01-10', days_left: 3, overdue: false, remaining_hours: 5 });

    expect(data.over_planned_tasks).toEqual([
      expect.objectContaining({ task_name: 'Sforata', planned_hours: 5, logged_hours: 8, excess_hours: 3 }),
    ]);

    const byType = Object.fromEntries(data.slot_conflicts.map((c: { type: string }) => [c.type, c]));
    expect(data.slot_conflicts).toHaveLength(1);
    expect(byType.SLOT_OVERLAP).toBeUndefined();
    expect(byType.RESOURCE_OVERLOAD).toMatchObject({ resource_id: resource.id, resource_name: 'Mario Rossi', dates: ['2030-01-08', '2030-01-09'] });
    expect(byType.RESOURCE_OVERLOAD.slot_ids).toEqual([s1.id, s2.id, travel.id].sort((a, b) => a - b));

    expect(data.travel_conflicts).toEqual([
      expect.objectContaining({ slot_id: travel.id, task_id: customer.id, resource_id: resource.id, dates: ['2030-01-09'] }),
    ]);
  });

  it('is limited to the window, requires authentication and respects the own scope', async () => {
    const { resource } = await warningsFixture();
    expect((await request(app).get('/api/v1/utils/warnings')).status).toBe(401);
    const { auth } = await loginAs(app, 'admin');
    const narrow = await request(app).get('/api/v1/utils/warnings?from=2030-01-07&days=0').set(auth);
    expect(narrow.body.data.imminent_deadlines.map((d: { task_name: string }) => d.task_name)).toEqual(['Scaduta']);
    expect(narrow.body.data.slot_conflicts).toEqual([]);
    expect((await request(app).get('/api/v1/utils/warnings?days=abc').set(auth)).status).toBe(400);

    // il ruolo resource (scope own) senza risorsa collegata non vede nulla; con la risorsa vede solo i suoi task
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    const none = await request(app).get('/api/v1/utils/warnings?from=2030-01-07').set(resourceAuth);
    expect(none.status).toBe(200);
    expect(none.body.data).toMatchObject({ imminent_deadlines: [], over_planned_tasks: [], slot_conflicts: [], travel_conflicts: [] });
    await prisma.user.update({ where: { email: USERS.resource }, data: { resourceId: resource.id } });
    const own = await request(app).get('/api/v1/utils/warnings?from=2030-01-07').set(resourceAuth);
    expect(own.body.data.imminent_deadlines.map((d: { task_name: string }) => d.task_name)).toEqual(['In scadenza']);
    expect(own.body.data.over_planned_tasks).toHaveLength(1);
  });
});
