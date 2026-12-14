import { Link } from 'react-router-dom';
import { projectsApi } from '../../api/endpoints';
import type { Project } from '../../api/types';
import { AsyncContent, EmptyState } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatHours } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';

/**
 * Risorse che hanno contribuito al progetto (GET /projects/:id/resources): ruolo, ore consuntivate, ore assegnate
 * e task su cui hanno consuntivo o assegnazioni. Le ore non visibili per permessi mancanti compaiono come «—».
 */
export function ProjectResourcesPanel({ project }: { project: Project }) {
  const { t, lang } = useI18n();
  const state = useAsync(() => projectsApi.resources(project.id), [project.id, project.logged_hours]);
  const hours = (value: number | null) => (value === null ? '—' : `${formatHours(value, lang)} h`);

  return (
    <div className="panel" data-testid="project-resources-panel">
      <div className="panel-header">
        <h2>{t('projects.resources.title')}</h2>
      </div>
      <p className="text-muted text-small">{t('projects.resources.hint')}</p>
      <AsyncContent state={state}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState>{t('projects.resources.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('projects.resources.resource')}</th>
                    <th>{t('projects.resources.role')}</th>
                    <th className="col-num">{t('projects.resources.logged')}</th>
                    <th className="col-num">{t('projects.resources.allocated')}</th>
                    <th>{t('projects.resources.tasks')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.resource_id} data-testid={`project-resource-${row.resource_id}`}>
                      <td>
                        <Link to={`/resources/${row.resource_id}`} className="strong-link">
                          {row.first_name} {row.last_name}
                        </Link>
                      </td>
                      <td>
                        {row.resource_type_name}
                        {row.role_label && <span className="text-muted"> · {row.role_label}</span>}
                      </td>
                      <td className="col-num">{hours(row.logged_hours)}</td>
                      <td className="col-num">{hours(row.allocated_hours)}</td>
                      <td>
                        <ul className="chip-row">
                          {row.tasks.map((task) => (
                            <li key={task.task_id}>
                              <Link to={`/projects/${project.id}/tasks/${task.task_id}`} className="chip">
                                {task.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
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
  );
}
