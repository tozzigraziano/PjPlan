import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { GlobalHosts, Landing, RequireAuth, RequirePermission } from './components/layout/AppShell';
import { useBreadcrumbs } from './lib/breadcrumbs';
import { EmptyState, Loading } from './components/ui';
import { useI18n } from './i18n';
import { SECTION, type Requirement } from './lib/permissions';
import { useAuthStore } from './stores/auth';
import { applyDocumentPreferences, useUiStore } from './stores/ui';

// Ogni pagina è un chunk separato (caricato alla prima visita): il bundle iniziale resta piccolo e le librerie pesanti
// (Chart.js nella dashboard, Leaflet nella mappa) non vengono scaricate finché non servono.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

const PermissionsPage = page(() => import('./pages/admin/PermissionsPage'), 'PermissionsPage');
const DataPage = page(() => import('./pages/admin/DataPage'), 'DataPage');
const SettingsPage = page(() => import('./pages/admin/SettingsPage'), 'SettingsPage');
const BugReportsPage = page(() => import('./pages/admin/BugReportsPage'), 'BugReportsPage');
const ResourceTypesPage = page(() => import('./pages/admin/ResourceTypesPage'), 'ResourceTypesPage');
const UsersPage = page(() => import('./pages/admin/UsersPage'), 'UsersPage');
const ClientDetailPage = page(() => import('./pages/ClientsPage'), 'ClientDetailPage');
const ClientsPage = page(() => import('./pages/ClientsPage'), 'ClientsPage');
const LoginPage = page(() => import('./pages/LoginPage'), 'LoginPage');
const MyAssignmentsPage = page(() => import('./pages/MyAssignmentsPage'), 'MyAssignmentsPage');
const PlanningPage = page(() => import('./pages/planning/PlanningPage'), 'PlanningPage');
const ProjectDetailPage = page(() => import('./pages/projects/ProjectDetailPage'), 'ProjectDetailPage');
const ProjectsPage = page(() => import('./pages/projects/ProjectsPage'), 'ProjectsPage');
const TaskDetailPage = page(() => import('./pages/projects/TaskDetailPage'), 'TaskDetailPage');
const TaskRedirect = page(() => import('./pages/projects/TaskRedirect'), 'TaskRedirect');
const HolidaysPage = page(() => import('./pages/RegistryPages'), 'HolidaysPage');
const TemplatesPage = page(() => import('./pages/RegistryPages'), 'TemplatesPage');
const LeaveRequestsPage = page(() => import('./pages/resources/ResourceDetailPage'), 'LeaveRequestsPage');
const ResourceDetailPage = page(() => import('./pages/resources/ResourceDetailPage'), 'ResourceDetailPage');
const ResourcesPage = page(() => import('./pages/resources/ResourcesPage'), 'ResourcesPage');
const DashboardPage = page(() => import('./pages/dashboard/DashboardPage'), 'DashboardPage');
const GanttPage = page(() => import('./pages/gantt/GanttPage'), 'GanttPage');
const KanbanPage = page(() => import('./pages/kanban/KanbanPage'), 'KanbanPage');
const ResourceLoadPage = page(() => import('./pages/resources/ResourceLoadPage'), 'ResourceLoadPage');
const AlertsPage = page(() => import('./pages/alerts/AlertsPage'), 'AlertsPage');
const TaskReviewPage = page(() => import('./pages/review/TaskReviewPage'), 'TaskReviewPage');
const AnnotationsPage = page(() => import('./pages/review/AnnotationsPage'), 'AnnotationsPage');
const MapPage = page(() => import('./pages/map/MapPage'), 'MapPage');
const CalendarPage = page(() => import('./pages/calendar/CalendarPage'), 'CalendarPage');
const GuidePage = page(() => import('./pages/guide/GuidePage'), 'GuidePage');
const WhatsNewPage = page(() => import('./pages/WhatsNewPage'), 'WhatsNewPage');

const read = (...keys: string[]): Requirement[] => keys.map((key) => ({ key, action: 'read' }));
const guard = (requires: Requirement[], element: ReactNode) => <RequirePermission requires={requires}>{element}</RequirePermission>;

function NotFound() {
  const { t } = useI18n();
  useBreadcrumbs([]);
  return (
    <EmptyState>
      <h1>{t('error.notFoundTitle')}</h1>
      <p>{t('error.NOT_FOUND')}</p>
    </EmptyState>
  );
}

function NoAccess() {
  const { t } = useI18n();
  useBreadcrumbs([]);
  return <EmptyState>{t('error.noSections')}</EmptyState>;
}

export default function App() {
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const theme = useUiStore((state) => state.theme);
  const lang = useUiStore((state) => state.lang);

  useEffect(() => applyDocumentPreferences(theme, lang), [theme, lang]);
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route index element={<Landing />} />
            <Route path="dashboard" element={guard(read(SECTION.projects, SECTION.tasks), <DashboardPage />)} />
            <Route path="my" element={guard(read(SECTION.tasks, SECTION.allocationSlots), <MyAssignmentsPage />)} />
            <Route
              path="planning"
              element={guard(read(SECTION.allocationSlots, SECTION.resources, SECTION.projects, SECTION.tasks), <PlanningPage />)}
            />
            <Route path="gantt" element={guard(read(SECTION.projects, SECTION.tasks), <GanttPage />)} />
            <Route path="kanban" element={guard(read(SECTION.projects, SECTION.tasks), <KanbanPage />)} />
            <Route
              path="resource-load"
              element={guard(read(SECTION.resources, SECTION.allocationSlots, SECTION.projects, SECTION.tasks), <ResourceLoadPage />)}
            />
            <Route path="calendar" element={guard(read(SECTION.projects, SECTION.tasks), <CalendarPage />)} />
            <Route path="alerts" element={guard(read(SECTION.tasks, SECTION.allocationSlots), <AlertsPage />)} />
            <Route path="review" element={guard(read(SECTION.projects, SECTION.tasks), <TaskReviewPage />)} />
            <Route path="annotations" element={guard(read(SECTION.projects, SECTION.tasks), <AnnotationsPage />)} />
            <Route path="map" element={guard(read(SECTION.clients, SECTION.projects, SECTION.tasks), <MapPage />)} />
            <Route path="projects" element={guard(read(SECTION.projects), <ProjectsPage />)} />
            <Route path="projects/:projectId/:tab?" element={guard(read(SECTION.projects), <ProjectDetailPage />)} />
            <Route path="projects/:projectId/tasks/:taskId" element={guard(read(SECTION.projects, SECTION.tasks), <TaskDetailPage />)} />
            <Route path="tasks/:taskId" element={guard(read(SECTION.tasks), <TaskRedirect />)} />
            <Route path="clients" element={guard(read(SECTION.clients), <ClientsPage />)} />
            <Route path="clients/:clientId" element={guard(read(SECTION.clients), <ClientDetailPage />)} />
            <Route path="resources" element={guard(read(SECTION.resources), <ResourcesPage />)} />
            <Route path="resources/:resourceId" element={guard(read(SECTION.resources), <ResourceDetailPage />)} />
            <Route path="leave-requests" element={guard(read(SECTION.leaveRequests), <LeaveRequestsPage />)} />
            <Route path="holidays" element={guard(read(SECTION.holidays), <HolidaysPage />)} />
            <Route path="templates" element={guard(read(SECTION.templates), <TemplatesPage />)} />
            <Route path="admin/users" element={guard(read(SECTION.users), <UsersPage />)} />
            <Route path="admin/permissions" element={guard(read(SECTION.permissions), <PermissionsPage />)} />
            <Route path="admin/resource-types" element={guard(read(SECTION.resourceTypes), <ResourceTypesPage />)} />
            <Route path="admin/settings" element={guard(read(SECTION.settings), <SettingsPage />)} />
            <Route path="admin/bug-reports" element={guard(read(SECTION.bugReports), <BugReportsPage />)} />
            <Route
              path="admin/data"
              element={
                <RequirePermission
                  requires={[]}
                  any={[
                    { key: SECTION.importExport, action: 'export' },
                    { key: SECTION.importExport, action: 'create' },
                  ]}
                >
                  <DataPage />
                </RequirePermission>
              }
            />
            <Route path="no-access" element={<NoAccess />} />
            {/* Guida utente: nessun permesso richiesto, basta essere autenticati */}
            <Route path="guide" element={<GuidePage />} />
            {/* Novità delle versioni: nessun permesso richiesto */}
            <Route path="whats-new" element={<WhatsNewPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
      <GlobalHosts />
    </BrowserRouter>
  );
}
