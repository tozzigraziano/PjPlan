import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { projectsApi } from '../../api/endpoints';
import type { Project } from '../../api/types';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { AsyncContent, EmptyState, PageHeader, ProjectStatusBadge } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n';
import { formatDate, formatHours } from '../../lib/dates';
import { userLabel } from '../../lib/format';
import {
  PROJECT_SORT_KEYS,
  duplicateProjectCodes,
  loadProjectSort,
  projectCodeKey,
  saveProjectSort,
  sortProjects,
  type ProjectSort,
} from '../../lib/projectSort';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { CopyProjectDialog } from './CopyProjectDialog';
import { ProjectDialog } from './ProjectDialog';

const NO_CLIENT = 'none';

/** Primo livello della gerarchia Cliente → Progetto → Revisione → Task. */
export function ProjectsPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.projects') }]);
  const [params, setParams] = useSearchParams();
  const clientFilter = params.get('client') ?? '';
  const statusFilter = params.get('status') ?? 'open';
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const canReadClients = useCan(SECTION.clients);
  const canCreate = useCan(SECTION.projects, 'create');
  const clients = useLookup('clients') ?? [];
  const users = useLookup('users') ?? [];
  const me = useAuthStore((s) => s.user);
  const [creating, setCreating] = useState(false);
  const [copying, setCopying] = useState<Project | null>(null);
  const [sort, setSortState] = useState<ProjectSort>(() => loadProjectSort(me?.id));
  const setSort = (next: ProjectSort) => {
    setSortState(next);
    saveProjectSort(me?.id, next);
  };
  const state = useAsync(() => projectsApi.list(statusFilter === 'all' ? undefined : { status: statusFilter }), [statusFilter]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const project of state.data ?? []) {
      const key = project.client_id === null ? NO_CLIENT : String(project.client_id);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [state.data]);

  const filtered = state.data?.filter((project: Project) => {
    if (clientFilter === NO_CLIENT && project.client_id !== null) return false;
    if (clientFilter && clientFilter !== NO_CLIENT && String(project.client_id) !== clientFilter) return false;
    const query = q.trim().toLowerCase();
    return (
      !query ||
      project.name.toLowerCase().includes(query) ||
      (project.code ?? '').toLowerCase().includes(query) ||
      (project.client_code ?? '').toLowerCase().includes(query)
    );
  });
  const clientName = (id: number | null) => (id === null ? t('projects.noClient') : (clients.find((c) => c.id === id)?.name ?? `#${id}`));
  // Dati preesistenti: il backend impedisce nuovi codici doppi, ma quelli già presenti vanno resi visibili
  const duplicates = useMemo(() => duplicateProjectCodes(state.data ?? []), [state.data]);
  const sorted =
    filtered &&
    sortProjects(filtered, sort, {
      // senza cliente / responsabile il valore è vuoto: finisce in fondo qualunque sia il verso
      clientName: (id) => (id === null ? '' : (clients.find((c) => c.id === id)?.name ?? '')),
      managerLabel: (id) => (id === null ? '' : userLabel(id, users, me)),
    });

  return (
    <section>
      <PageHeader
        title={t('nav.projects')}
        subtitle={t('projects.subtitle')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> {t('projects.new')}
            </button>
          )
        }
      />
      <div className={canReadClients ? 'split-layout' : undefined}>
        {canReadClients && (
          <nav className="panel client-nav" aria-label={t('projects.clientNav')}>
            <h2 className="panel-title">{t('nav.clients')}</h2>
            <ul>
              <li>
                <button type="button" className={clientFilter === '' ? 'active' : undefined} aria-pressed={clientFilter === ''} onClick={() => setParam('client', '')}>
                  {t('projects.allClients')} <span className="count">{state.data?.length ?? ''}</span>
                </button>
              </li>
              {clients.map((client) => (
                <li key={client.id}>
                  <button
                    type="button"
                    className={clientFilter === String(client.id) ? 'active' : undefined}
                    aria-pressed={clientFilter === String(client.id)}
                    onClick={() => setParam('client', String(client.id))}
                  >
                    {client.name} <span className="count">{counts.get(String(client.id)) ?? 0}</span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className={clientFilter === NO_CLIENT ? 'active' : undefined} aria-pressed={clientFilter === NO_CLIENT} onClick={() => setParam('client', NO_CLIENT)}>
                  {t('projects.noClient')} <span className="count">{counts.get(NO_CLIENT) ?? 0}</span>
                </button>
              </li>
            </ul>
          </nav>
        )}
        <div>
          <div className="toolbar">
            <input type="search" placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="inline-field">
              <span>{t('common.status')}</span>
              <select value={statusFilter} onChange={(e) => setParam('status', e.target.value === 'open' ? '' : e.target.value)}>
                <option value="open">{t('projectStatus.open')}</option>
                <option value="closed">{t('projectStatus.closed')}</option>
                <option value="all">{t('common.all')}</option>
              </select>
            </label>
            <label className="inline-field">
              <span>{t('projects.sortBy')}</span>
              <select value={sort.key} onChange={(e) => setSort({ ...sort, key: e.target.value as ProjectSort['key'] })} data-testid="project-sort-key">
                {PROJECT_SORT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {t(`projects.sort.${key}` as MessageKey)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSort({ ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}
              aria-label={sort.dir === 'asc' ? t('projects.sortAsc') : t('projects.sortDesc')}
              title={sort.dir === 'asc' ? t('projects.sortAsc') : t('projects.sortDesc')}
              data-testid="project-sort-dir"
              data-dir={sort.dir}
            >
              <Icon name={sort.dir === 'asc' ? 'chevron-up' : 'chevron-down'} />
            </button>
            {clientFilter && clientFilter !== NO_CLIENT && (
              <Link to={`/clients/${clientFilter}`} className="btn btn-sm">
                <Icon name="building" /> {t('projects.openClient')}
              </Link>
            )}
          </div>
          <AsyncContent state={{ ...state, data: sorted }}>
            {(projects) =>
              projects.length === 0 ? (
                <EmptyState>{t('projects.empty')}</EmptyState>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('common.name')}</th>
                        <th>{t('projects.client')}</th>
                        <th>{t('projects.manager')}</th>
                        <th>{t('common.status')}</th>
                        <th className="col-num">{t('projects.plannedHours')}</th>
                        <th className="col-num">{t('projects.loggedHours')}</th>
                        <th>{t('projects.start')}</th>
                        <th>{t('projects.end')}</th>
                        <th className="col-actions">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projects.map((project) => (
                        <tr key={project.id} data-testid="project-row">
                          <td>
                            <Link to={`/projects/${project.id}`} className="strong-link">
                              {project.code && <span className="text-muted">{project.code} · </span>}
                              {project.name}
                            </Link>
                            {project.code && duplicates.has(projectCodeKey(project.code)) && (
                              <span className="badge badge-warning" title={t('projects.duplicateCodeHint')} data-testid="project-duplicate-code">
                                {t('projects.duplicateCode')}
                              </span>
                            )}
                            {project.client_code && (
                              <div className="text-muted text-small">
                                {t('projects.clientCode')}: {project.client_code}
                              </div>
                            )}
                          </td>
                          <td>{clientName(project.client_id)}</td>
                          <td>{userLabel(project.project_manager_id, users, me)}</td>
                          <td>
                            <ProjectStatusBadge status={project.status} />
                          </td>
                          <td className="col-num">{formatHours(project.planned_hours, lang)} h</td>
                          <td className="col-num">{formatHours(project.logged_hours, lang)} h</td>
                          <td>{formatDate(project.start_date, lang)}</td>
                          <td>{formatDate(project.end_date, lang)}</td>
                          <td className="col-actions">
                            {canCreate && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setCopying(project)}
                                aria-label={t('projects.copyOf', { name: project.name })}
                                title={t('projects.copy')}
                                data-testid="project-row-copy"
                              >
                                <Icon name="copy" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </AsyncContent>
        </div>
      </div>
      {copying && (
        <CopyProjectDialog project={copying} onClose={() => setCopying(null)} onCopied={(copy) => navigate(`/projects/${copy.id}`)} />
      )}
      {creating && (
        <ProjectDialog
          project={null}
          defaultClientId={clientFilter && clientFilter !== NO_CLIENT ? Number(clientFilter) : null}
          onClose={() => setCreating(false)}
          onSaved={(project) => navigate(`/projects/${project.id}`)}
        />
      )}
    </section>
  );
}
