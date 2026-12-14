import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { resourcesApi } from '../../api/endpoints';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { ReportPanel } from '../../components/ReportPanel';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { AsyncContent, ColorDot, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatHours } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { resourceName, useLookup, useLookupStore } from '../../stores/lookups';
import { toast } from '../../stores/toast';
import { AbsencesPanel, PermitsPanel, TravelBlocksPanel } from './AvailabilityPanels';
import { LeaveRequestsPanel } from './LeaveRequestsPanel';
import { ResourceDialog, WorkingDays } from './ResourceDialog';

/** Dettaglio risorsa: anagrafica, assenze, permessi orari, blocchi trasferte e richieste ferie/permessi. */
export function ResourceDetailPage() {
  const { t, lang } = useI18n();
  const resourceId = Number(useParams().resourceId);
  const navigate = useNavigate();
  const state = useAsync(() => resourcesApi.get(resourceId), [resourceId]);
  const types = useLookup('resourceTypes') ?? [];
  const canUpdate = useCan(SECTION.resources, 'update');
  const canDelete = useCan(SECTION.resources, 'delete');
  const canAbsences = useCan(SECTION.absences);
  const canPermits = useCan(SECTION.permits);
  const canTravel = useCan(SECTION.travelBlocks);
  const canLeave = useCan(SECTION.leaveRequests);
  const [editing, setEditing] = useState(false);
  useBreadcrumbs([{ label: t('nav.resources'), to: '/resources' }, { label: state.data ? resourceName(state.data) : '…' }]);

  const remove = async () => {
    if (!state.data) return;
    if (!(await confirmDialog({ title: t('resources.delete'), message: t('resources.deleteConfirm', { name: resourceName(state.data) }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await resourcesApi.remove(resourceId);
      useLookupStore.getState().invalidate('resources');
      toast.success(t('common.deleted'));
      navigate('/resources');
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <AsyncContent state={state}>
      {(resource) => (
        <section>
          <PageHeader
            title={
              <>
                <ColorDot color={resource.color} /> {resourceName(resource)}
                {resource.hidden && <span className="badge badge-neutral">{t('resources.hidden')}</span>}
              </>
            }
            subtitle={[resource.role_label, resource.department].filter(Boolean).join(' · ') || undefined}
            actions={
              <>
                {canUpdate && (
                  <button type="button" className="btn" onClick={() => setEditing(true)}>
                    <Icon name="edit" /> {t('common.edit')}
                  </button>
                )}
                {canDelete && (
                  <button type="button" className="btn btn-danger-ghost" onClick={() => void remove()}>
                    <Icon name="trash" /> {t('common.delete')}
                  </button>
                )}
              </>
            }
          />
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-label">{t('resources.type')}</span>
              <span className="stat-value">{types.find((type) => type.id === resource.resource_type_id)?.name ?? `#${resource.resource_type_id}`}</span>
            </div>
            <div className="stat">
              <span className="stat-label">{t('resources.email')}</span>
              <span className="stat-value" data-testid="resource-email">
                {resource.email ?? '—'}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">{t('resources.hoursPerDay')}</span>
              <span className="stat-value">{formatHours(resource.hours_per_day, lang)} h</span>
            </div>
            <div className="stat">
              <span className="stat-label">{t('resources.workingDays')}</span>
              <span className="stat-value">
                <WorkingDays days={resource.working_days} />
              </span>
            </div>
          </div>
          <div className="detail-grid">
            {canAbsences && <AbsencesPanel resourceId={resource.id} />}
            {canPermits && <PermitsPanel resourceId={resource.id} />}
            {canTravel && <TravelBlocksPanel resourceId={resource.id} />}
          </div>
          {canLeave && <LeaveRequestsPanel resourceId={resource.id} />}
          <ReportPanel kind="resources" id={resource.id} title={t('report.resourceTitle')} />
          {editing && (
            <ResourceDialog
              resource={resource}
              onClose={() => setEditing(false)}
              onSaved={(saved) => {
                state.setData(saved);
                setEditing(false);
              }}
            />
          )}
        </section>
      )}
    </AsyncContent>
  );
}

export function LeaveRequestsPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.leaveRequests') }]);
  return (
    <section>
      <PageHeader title={t('nav.leaveRequests')} subtitle={t('leave.subtitle')} />
      <LeaveRequestsPanel />
    </section>
  );
}
