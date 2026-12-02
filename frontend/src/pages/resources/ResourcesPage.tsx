import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { resourcesApi } from '../../api/endpoints';
import type { Resource } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { AsyncContent, Checkbox, ColorDot, EmptyState, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatHours } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { resourceName, useLookup, useLookupStore } from '../../stores/lookups';
import { toast } from '../../stores/toast';
import { ResourceDialog, WorkingDays } from './ResourceDialog';

const byOrder = (a: Resource, b: Resource) => a.sort_order - b.sort_order || a.last_name.localeCompare(b.last_name) || a.id - b.id;

export function ResourcesPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.resources') }]);
  const navigate = useNavigate();
  const state = useAsync(() => resourcesApi.list(), []);
  const types = useLookup('resourceTypes') ?? [];
  const canCreate = useCan(SECTION.resources, 'create');
  const canUpdate = useCan(SECTION.resources, 'update');
  const canDelete = useCan(SECTION.resources, 'delete');
  const [showHidden, setShowHidden] = useState(true);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  const all = state.data ?? [];
  const query = q.trim().toLowerCase();
  const visible = state.data?.filter((resource) => (showHidden || !resource.hidden) && (!query || resourceName(resource).toLowerCase().includes(query)));

  const replace = (updated: Resource[]) =>
    state.setData((list) => {
      const byId = new Map(updated.map((item) => [item.id, item]));
      return list?.map((item) => byId.get(item.id) ?? item).sort(byOrder);
    });

  // Ordinamento esplicito (PUT /resources/:id/order): la posizione nell'elenco diventa sort_order
  const move = async (resource: Resource, direction: -1 | 1) => {
    const ordered = [...all];
    const index = ordered.findIndex((item) => item.id === resource.id);
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    try {
      const changed = ordered.map((item, position) => ({ item, position })).filter(({ item, position }) => item.sort_order !== position);
      replace(await mapLimit(changed, 4, ({ item, position }) => resourcesApi.order(item.id, position)));
      useLookupStore.getState().invalidate('resources');
    } catch (error) {
      notifyError(error);
      void state.reload();
    }
  };

  const toggleHidden = async (resource: Resource) => {
    try {
      replace([await resourcesApi.update(resource.id, { hidden: !resource.hidden })]);
      useLookupStore.getState().invalidate('resources');
    } catch (error) {
      notifyError(error);
    }
  };

  const remove = async (resource: Resource) => {
    if (!(await confirmDialog({ title: t('resources.delete'), message: t('resources.deleteConfirm', { name: resourceName(resource) }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await resourcesApi.remove(resource.id);
      state.setData((list) => list?.filter((item) => item.id !== resource.id));
      useLookupStore.getState().invalidate('resources');
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section>
      <PageHeader
        title={t('nav.resources')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> {t('resources.new')}
            </button>
          )
        }
      />
      <div className="toolbar">
        <input type="search" placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Checkbox label={t('resources.showHidden')} checked={showHidden} onChange={setShowHidden} />
      </div>
      <AsyncContent state={{ ...state, data: visible }}>
        {(resources) =>
          resources.length === 0 ? (
            <EmptyState>{t('resources.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    {canUpdate && <th className="col-order">{t('common.order')}</th>}
                    <th>{t('common.name')}</th>
                    <th>{t('resources.type')}</th>
                    <th>{t('resources.department')}</th>
                    <th className="col-num">{t('resources.hoursPerDay')}</th>
                    <th>{t('resources.workingDays')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {resources.map((resource) => {
                    const index = all.findIndex((item) => item.id === resource.id);
                    return (
                      <tr key={resource.id} className={resource.hidden ? 'row-muted' : undefined}>
                        {canUpdate && (
                          <td className="col-order">
                            <button type="button" className="btn btn-sm" disabled={index === 0} onClick={() => void move(resource, -1)} aria-label={t('common.moveUp', { name: resourceName(resource) })}>
                              <Icon name="chevron-up" />
                            </button>
                            <button type="button" className="btn btn-sm" disabled={index === all.length - 1} onClick={() => void move(resource, 1)} aria-label={t('common.moveDown', { name: resourceName(resource) })}>
                              <Icon name="chevron-down" />
                            </button>
                          </td>
                        )}
                        <td>
                          <Link to={`/resources/${resource.id}`} className="strong-link">
                            <ColorDot color={resource.color} /> {resourceName(resource)}
                          </Link>
                          {resource.role_label && <span className="text-muted text-small"> · {resource.role_label}</span>}
                          {resource.hidden && <span className="badge badge-neutral">{t('resources.hidden')}</span>}
                        </td>
                        <td>{types.find((type) => type.id === resource.resource_type_id)?.name ?? `#${resource.resource_type_id}`}</td>
                        <td>{resource.department ?? '—'}</td>
                        <td className="col-num">{formatHours(resource.hours_per_day, lang)}</td>
                        <td>
                          <WorkingDays days={resource.working_days} />
                        </td>
                        <td className="col-actions">
                          {canUpdate && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => void toggleHidden(resource)}
                              aria-label={`${resource.hidden ? t('resources.show') : t('resources.hide')} ${resourceName(resource)}`}
                              title={resource.hidden ? t('resources.show') : t('resources.hide')}
                            >
                              <Icon name={resource.hidden ? 'eye' : 'eye-off'} />
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(resource)} aria-label={`${t('common.delete')} ${resourceName(resource)}`}>
                              <Icon name="trash" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </AsyncContent>
      {creating && <ResourceDialog resource={null} onClose={() => setCreating(false)} onSaved={(resource) => navigate(`/resources/${resource.id}`)} />}
    </section>
  );
}
