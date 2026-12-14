import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { SLOT_EXPORT_COLUMNS } from '../src/routes/exports';
import { buildApp, createResource, createResourceType, linkUserToResource, loginAs, prisma, resetDb, USERS } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const binary = (res: request.Response, callback: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};
const getBinary = (url: string, auth: { Authorization: string }) =>
  request(app).get(url).set(auth).buffer(true).parse(binary);

const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

/**
 * Progetto "Impianto" (project manager: pm), task "Montaggio" (responsabile: dm), slot della risorsa Mario
 * (collegata all'utente "resource") e commento/allegato. 2027-03-01 è lunedì.
 */
async function fixture() {
  const { auth } = await loginAs(app, 'admin');
  const type = await createResourceType();
  const mario = await createResource(type.id, { firstName: 'Mario' });
  const anna = await createResource(type.id, { firstName: 'Anna' });
  await linkUserToResource('resource', mario.id);
  const pm = await user(USERS.project_manager);
  const dm = await user(USERS.department_manager);
  const admin = await user(USERS.admin);
  const client = await prisma.client.create({ data: { name: 'ACME' } });
  const project = await prisma.project.create({
    data: { name: 'Impianto <A&B>', code: 'IMP-1', clientId: client.id, projectManagerId: pm.id },
  });
  const task = await prisma.task.create({
    data: { projectId: project.id, name: 'Montaggio', plannedHours: 40, loggedHours: 10, remainingHours: 30, completionPct: 25, taskOwnerId: dm.id },
  });
  const slot = await prisma.allocationSlot.create({
    data: {
      taskId: task.id,
      resourceId: mario.id,
      startDate: new Date('2027-03-01'),
      endDate: new Date('2027-03-05'),
      allocatedHours: 40,
      notes: '=SUM(A1)',
    },
  });
  await prisma.allocationSlot.create({
    data: { taskId: task.id, resourceId: anna.id, startDate: new Date('2027-04-05'), endDate: new Date('2027-04-06'), allocatedHours: 8, notes: 'a,"b"' },
  });
  await prisma.taskComment.create({ data: { taskId: task.id, authorId: admin.id, content: 'Verificare il |cablaggio|' } });
  await prisma.attachment.create({
    data: { projectId: project.id, taskId: task.id, title: 'Schema', fileUrl: 'https://example.com/s.pdf', uploadedBy: admin.id },
  });
  return { auth, mario, anna, project, task, slot, pm, dm };
}

describe('PDF exports', () => {
  it('returns a valid PDF for a resource, a project and a task', async () => {
    const { auth, mario, project, task } = await fixture();
    for (const url of [
      `/api/v1/resources/${mario.id}/export/pdf?from=2027-03-01&to=2027-03-31`,
      `/api/v1/projects/${project.id}/export/pdf`,
      `/api/v1/tasks/${task.id}/export/pdf?sections=hours,comments&lang=en`,
    ]) {
      const res = await getBinary(url, auth);
      expect(res.status, url).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('attachment');
      const body = res.body as Buffer;
      expect(body.subarray(0, 5).toString()).toBe('%PDF-');
      expect(body.subarray(-16).toString()).toContain('%%EOF');
      expect(body.length).toBeGreaterThan(1000);
    }
  });

  it('validates sections, language and date range', async () => {
    const { auth, mario, project } = await fixture();
    const bad = await request(app).get(`/api/v1/projects/${project.id}/export/pdf?sections=hours,bogus`).set(auth);
    expect(bad.status).toBe(400);
    expect((await request(app).get(`/api/v1/projects/${project.id}/export/pdf?lang=fr`).set(auth)).status).toBe(400);
    const range = await request(app).get(`/api/v1/resources/${mario.id}/export/pdf?from=2027-04-01&to=2027-03-01`).set(auth);
    expect(range.body.error.code).toBe('INVALID_DATE_RANGE');
    expect((await request(app).get('/api/v1/resources/9999/export/pdf').set(auth)).status).toBe(404);
  });

  it('requires the export permission (and respects the own data scope)', async () => {
    const { mario, anna, project } = await fixture();
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    expect((await request(app).get(`/api/v1/projects/${project.id}/export/pdf`).set(resourceAuth)).status).toBe(403);
    expect((await request(app).get(`/api/v1/resources/${mario.id}/export/pdf`)).status).toBe(401);

    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'resources' } },
      data: { canExport: true },
    });
    expect((await getBinary(`/api/v1/resources/${mario.id}/export/pdf`, resourceAuth)).status).toBe(200);
    const foreign = await request(app).get(`/api/v1/resources/${anna.id}/export/pdf`).set(resourceAuth);
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe('OUT_OF_SCOPE');
  });
});

describe('Markdown and email exports', () => {
  it('exports the project report as Markdown with the selected sections', async () => {
    const { auth, project } = await fixture();
    const full = await request(app).get(`/api/v1/projects/${project.id}/export/markdown?lang=en`).set(auth);
    expect(full.status).toBe(200);
    expect(full.headers['content-type']).toContain('text/markdown');
    expect(full.text).toContain('# Project: Impianto <A&B>');
    expect(full.text).toContain('- **Planned hours:** 40');
    expect(full.text).toContain('- **Logged hours:** 10');
    expect(full.text).toContain('- **Remaining hours:** 30');
    expect(full.text).toContain('| Montaggio | open | dm@test.local |');
    expect(full.text).toContain('Mario Rossi');
    expect(full.text).toContain('Verificare il \\|cablaggio\\|');
    expect(full.text).toContain('https://example.com/s.pdf');

    const partial = await request(app).get(`/api/v1/projects/${project.id}/export/markdown?sections=hours&lang=it`).set(auth);
    expect(partial.text).toContain('## Ore');
    expect(partial.text).toContain('Ore pianificate');
    expect(partial.text).not.toContain('Montaggio');
  });

  it('prepares the project email payload: subject, team recipients and escaped HTML', async () => {
    const { auth, project } = await fixture();
    const res = await request(app).get(`/api/v1/projects/${project.id}/export/email?sections=hours,tasks&lang=en`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.subject).toBe('Project report: Impianto <A&B>');
    // project manager, task owner e utente della risorsa assegnata tramite slot
    expect(res.body.data.recipients).toEqual(['dm@test.local', 'pm@test.local', 'resource@test.local']);
    const html = res.body.data.html as string;
    expect(html).toContain('Impianto &lt;A&amp;B&gt;');
    expect(html).not.toContain('<A&B>');
    expect(html).toContain('<table');
    expect(html).toContain('Montaggio');
    expect(html).not.toContain('Verificare');
  });

  it('prepares task and resource email payloads', async () => {
    const { auth, task, mario, anna } = await fixture();
    const taskMail = await request(app).get(`/api/v1/tasks/${task.id}/export/email?lang=en`).set(auth);
    expect(taskMail.body.data.subject).toBe('Task report: Montaggio (Impianto <A&B>)');
    expect(taskMail.body.data.recipients).toEqual(['dm@test.local', 'pm@test.local', 'resource@test.local']);
    expect(taskMail.body.data.html).toContain('Verificare il |cablaggio|');

    const resourceMail = await request(app).get(`/api/v1/resources/${mario.id}/export/email?from=2027-03-01&to=2027-03-31&lang=it`).set(auth);
    expect(resourceMail.body.data.subject).toBe('Pianificazione assegnazioni: Mario Rossi (2027-03-01 - 2027-03-31)');
    expect(resourceMail.body.data.recipients).toEqual(['resource@test.local']);
    expect(resourceMail.body.data.html).toContain('2027-03-05');
    expect(resourceMail.body.data.html).not.toContain('2027-04-05');
    // Anna non ha un utente collegato: nessun destinatario
    const annaMail = await request(app).get(`/api/v1/resources/${anna.id}/export/email`).set(auth);
    expect(annaMail.body.data.recipients).toEqual([]);
  });
});

describe('allocation slots export (CSV / Excel)', () => {
  it('exports CSV with header, filters, quoting and formula neutralization', async () => {
    const { auth, mario, project } = await fixture();
    const res = await request(app).get('/api/v1/slots/export?format=csv').set(auth);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const lines = res.text.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe(SLOT_EXPORT_COLUMNS.join(','));
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(`${mario.id},Mario Rossi,2027-03-01,2027-03-05,40,100,0,false,false,false,'=SUM(A1)`);
    expect(lines[1]).toContain(`${project.id},Impianto <A&B>`);
    expect(lines[2]).toContain('"a,""b"""');

    const filtered = await request(app).get(`/api/v1/slots/export?resource_id=${mario.id}&from=2027-03-03&to=2027-03-10`).set(auth);
    expect(filtered.text.trimEnd().split('\r\n')).toHaveLength(2);
    const none = await request(app).get('/api/v1/slots/export?from=2028-01-01').set(auth);
    expect(none.text.trimEnd().split('\r\n')).toEqual([`\uFEFF${SLOT_EXPORT_COLUMNS.join(',')}`]);
    const byProject = await request(app).get(`/api/v1/slots/export?project_id=${project.id + 1}`).set(auth);
    expect(byProject.text.trimEnd().split('\r\n')).toHaveLength(1);
  });

  it('exports an Excel workbook that can be read back', async () => {
    const { auth, mario } = await fixture();
    const res = await getBinary('/api/v1/slots/export?format=xlsx', auth);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as never);
    const sheet = workbook.getWorksheet('Slots')!;
    expect(sheet.rowCount).toBe(3);
    expect(sheet.getRow(1).values).toEqual([undefined, ...SLOT_EXPORT_COLUMNS]);
    const first = sheet.getRow(2);
    const cell = (name: string) => first.getCell(SLOT_EXPORT_COLUMNS.indexOf(name) + 1).value;
    expect(cell('resource')).toBe('Mario Rossi');
    expect(cell('resource_id')).toBe(mario.id);
    expect(cell('allocated_hours')).toBe(40);
    // la nota che inizia con "=" resta testo, non una formula
    expect(cell('notes')).toBe('=SUM(A1)');
  });

  it('requires the export permission on allocation_slots and applies the own scope', async () => {
    const { mario } = await fixture();
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    expect((await request(app).get('/api/v1/slots/export').set(resourceAuth)).status).toBe(403);
    expect((await request(app).get('/api/v1/slots/export')).status).toBe(401);
    expect((await request(app).get('/api/v1/slots/export').set((await loginAs(app, 'project_manager')).auth)).status).toBe(200);

    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'allocation_slots' } },
      data: { canExport: true },
    });
    const own = await request(app).get('/api/v1/slots/export').set(resourceAuth);
    const lines = own.text.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`,${mario.id},Mario Rossi,`);
    expect((await request(app).get('/api/v1/slots/export?format=ods').set(resourceAuth)).status).toBe(400);
  });
});
