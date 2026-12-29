/**
 * Seed idempotente: utente admin iniziale + permessi di default per i quattro ruoli.
 *
 *   npm run prisma:seed        (richiede DATABASE_URL raggiungibile e lo schema già applicato)
 *
 * Variabili d'ambiente: ADMIN_EMAIL (default admin@example.com), ADMIN_PASSWORD (default di sviluppo
 * "ChangeMe!2026": va CAMBIATA subito; in produzione il seed rifiuta di partire senza ADMIN_PASSWORD).
 * Rieseguire il seed non sovrascrive né la password dell'admin né permessi già modificati dall'admin.
 */
import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import { z } from 'zod';
import { hashPassword, passwordSchema } from '../src/lib/password';
import { migrateRevisionStatuses } from '../src/services/revisions';
import { migrateLegacyTaskLinks } from '../src/services/taskLinks';
import { emailSchema } from '../src/lib/validate';

export const DEV_DEFAULT_ADMIN_PASSWORD = 'ChangeMe!2026';

// Sigle azioni: r=read c=create u=update d=delete a=approve e=export
type Flags = string;

const SECTIONS = [
  'users',
  'permissions',
  'resource_types',
  'resources',
  'absences',
  'permits',
  'travel_blocks',
  'leave_requests',
  'clients',
  'plants',
  'holidays',
  'projects',
  'revisions',
  'milestones',
  'tasks',
  'allocation_slots',
  'time_logs',
  'interventions',
  'issues',
  'attachments',
  'meetings',
  'offers',
  'project_updates',
  'task_comments',
  'templates',
  'notifications',
  'settings',
  'import_export',
  'bug_reports',
] as const;

type Section = (typeof SECTIONS)[number];

// Ambito dati (data_scope) di default per ruolo; vale solo per le sezioni con almeno un'azione consentita
const DATA_SCOPE: Record<UserRole, string> = {
  admin: 'all',
  project_manager: 'all',
  department_manager: 'department',
  resource: 'own',
};

// Le sezioni non elencate per un ruolo non hanno alcuna azione abilitata.
export const DEFAULT_PERMISSIONS: Record<UserRole, Partial<Record<Section, Flags>>> = {
  // admin: tutto
  admin: Object.fromEntries(SECTIONS.map((section) => [section, 'rcudae'])),

  // project_manager: gestisce clienti, progetti, task, slot e consuntivi; sola lettura sulle risorse
  project_manager: {
    resource_types: 'r',
    resources: 're',
    absences: 'r',
    permits: 'r',
    travel_blocks: 'r',
    leave_requests: 'r',
    clients: 'rcude',
    plants: 'r',
    holidays: 'r',
    projects: 'rcude',
    revisions: 'rcud',
    milestones: 'rcud',
    tasks: 'rcude',
    allocation_slots: 'rcude',
    time_logs: 'rcud',
    interventions: 'rcud',
    issues: 'rcud',
    attachments: 'rcud',
    meetings: 'rcud',
    offers: 'rcude',
    project_updates: 'rcud',
    task_comments: 'rcud',
    templates: 'rcud',
    notifications: 'ru',
  },

  // department_manager: gestisce risorse del proprio reparto, disponibilità e approva le richieste di assenza
  department_manager: {
    resource_types: 'r',
    resources: 'rcude',
    absences: 'rcud',
    permits: 'rcud',
    travel_blocks: 'rcud',
    leave_requests: 'rua',
    clients: 'r',
    plants: 'r',
    holidays: 'r',
    projects: 'r',
    revisions: 'r',
    milestones: 'r',
    tasks: 'r',
    allocation_slots: 'rcude',
    time_logs: 'r',
    interventions: 'r',
    issues: 'r',
    attachments: 'r',
    meetings: 'r',
    project_updates: 'r',
    task_comments: 'rcud',
    templates: 'r',
    notifications: 'ru',
  },

  // resource: sola lettura dei propri dati, può creare richieste di assenza e registrare ore
  resource: {
    resources: 'r',
    absences: 'r',
    permits: 'r',
    travel_blocks: 'r',
    leave_requests: 'rc',
    holidays: 'r',
    projects: 'r',
    revisions: 'r',
    milestones: 'r',
    tasks: 'r',
    allocation_slots: 'r',
    time_logs: 'rcu',
    meetings: 'r',
    project_updates: 'r',
    task_comments: 'rc',
    notifications: 'ru',
  },
};

export interface SeedOptions {
  adminEmail: string;
  adminPassword: string;
  bcryptCost: number;
}

export interface SeedResult {
  adminCreated: boolean;
  permissionsCreated: number;
  taskLinksMigrated: number;
  revisionsClosed: number;
}

export async function seedAdmin(prisma: PrismaClient, options: SeedOptions): Promise<boolean> {
  const email = options.adminEmail.toLowerCase();
  const existingAdmin = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingAdmin) return false;
  const passwordHash = await hashPassword(options.adminPassword, options.bcryptCost);
  await prisma.user.create({ data: { email, passwordHash, role: UserRole.admin, isActive: true } });
  return true;
}

// skipDuplicates: le righe esistenti (eventualmente personalizzate dall'admin) restano invariate
export async function seedPermissions(prisma: PrismaClient): Promise<number> {
  const data = (Object.values(UserRole) as UserRole[]).flatMap((role) =>
    SECTIONS.map((section) => {
      const flags = DEFAULT_PERMISSIONS[role][section] ?? '';
      return {
        role,
        resourceKey: section,
        canRead: flags.includes('r'),
        canCreate: flags.includes('c'),
        canUpdate: flags.includes('u'),
        canDelete: flags.includes('d'),
        canApprove: flags.includes('a'),
        canExport: flags.includes('e'),
        dataScope: flags ? DATA_SCOPE[role] : null,
      };
    }),
  );
  const { count } = await prisma.rolePermission.createMany({ data, skipDuplicates: true });
  return count;
}

export async function seedDatabase(prisma: PrismaClient, options: SeedOptions): Promise<SeedResult> {
  const adminCreated = await seedAdmin(prisma, options);
  const permissionsCreated = await seedPermissions(prisma);
  // Collegamenti task legacy (colonne singole) → task_links: idempotente, ripetibile a ogni avvio
  const taskLinksMigrated = await migrateLegacyTaskLinks(prisma);
  // Stato delle revisioni (feedback 33): i progetti chiusi con revisioni aperte vengono allineati; idempotente
  const revisionsClosed = await migrateRevisionStatuses(prisma);
  return { adminCreated, permissionsCreated, taskLinksMigrated, revisionsClosed };
}


async function main(): Promise<void> {
  const production = process.env.NODE_ENV === 'production';
  const config = z
    .object({
      ADMIN_EMAIL: emailSchema.default('admin@example.com'),
      ADMIN_PASSWORD: production
        ? passwordSchema
        : passwordSchema.default(DEV_DEFAULT_ADMIN_PASSWORD),
      BCRYPT_COST: z.coerce.number().int().min(12).default(12),
    })
    .parse({
      ...process.env,
      // valori vuoti (es. "ADMIN_PASSWORD=" copiato da .env.example) equivalgono a "non impostato"
      ADMIN_EMAIL: process.env.ADMIN_EMAIL || undefined,
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || undefined,
    });

  const prisma = new PrismaClient();
  try {
    const result = await seedDatabase(prisma, {
      adminEmail: config.ADMIN_EMAIL,
      adminPassword: config.ADMIN_PASSWORD,
      bcryptCost: config.BCRYPT_COST,
    });
    console.log(
      `Seed completed: admin ${result.adminCreated ? 'created' : 'already present'} (${config.ADMIN_EMAIL}), ` +
        `${result.permissionsCreated} new permission rows.`,
    );
    if (result.adminCreated && !process.env.ADMIN_PASSWORD) {
      console.warn('WARNING: admin created with the development default password. Change it immediately.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
