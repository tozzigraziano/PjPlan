import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { clientsApi, plantsApi } from '../../api/endpoints';
import type { ClientAddress, Plant } from '../../api/types';
import { Checkbox, EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { tasksByStatus } from '../../lib/dashboard';
import { buildPlaces, filterPlaces, hasCoordinates, NO_MAP_FILTERS, partitionPlaces, type MapFilters, type MapPlace } from '../../lib/mapItems';
import { SECTION } from '../../lib/permissions';
import { mapLimit, useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { useBoardData } from '../../stores/board';
import { useLookup } from '../../stores/lookups';

// Leaflet e il suo CSS vengono scaricati solo aprendo questa pagina
const LeafletMap = lazy(() => import('./LeafletMap'));

const CONCURRENCY = 6;

/**
 * Mappa attività (interpretazione): i luoghi già censiti — indirizzi dei clienti e sedi con latitudine/longitudine —
 * come marcatori, con i task che si svolgono lì (`address_id` / `plant_id`) nel popup. I luoghi senza coordinate non
 * si possono mettere sulla mappa e sono elencati a parte. Nessuna geocodifica: le coordinate si inseriscono nel cliente.
 */
export function MapPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.map') }]);
  const board = useBoardData();
  const clients = useLookup('clients');
  const canPlants = useCan(SECTION.plants);
  const [filters, setFilters] = useState<MapFilters>(NO_MAP_FILTERS);
  const [selected, setSelected] = useState<{ key: string } | null>(null);
  const [tilesFailed, setTilesFailed] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);

  const clientKey = (clients ?? []).map((client) => client.id).join(',');
  const places = useAsync(async () => {
    const list = clients ?? [];
    const [addresses, plants] = await Promise.all([
      mapLimit(list, CONCURRENCY, (client) => clientsApi.addresses(client.id).catch((): ClientAddress[] => [])),
      canPlants ? plantsApi.list().catch((): Plant[] => []) : Promise.resolve<Plant[]>([]),
    ]);
    return { addresses: addresses.flat(), plants };
  }, [clientKey, canPlants]);

  const all = useMemo(
    () => (clients && places.data && board.data ? buildPlaces({ clients, addresses: places.data.addresses, plants: places.data.plants, tasks: board.data.tasks }) : []),
    [clients, places.data, board.data],
  );
  const filtered = useMemo(() => filterPlaces(all, filters), [all, filters]);
  const { located, unlocated } = useMemo(() => partitionPlaces(filtered), [filtered]);
  const markers = useMemo(() => located.filter(hasCoordinates) as (MapPlace & { lat: number; lng: number })[], [located]);
  const loading = !clients || (!places.data && !places.error) || (!board.data && !board.error);
  const error = places.error ?? board.error;

  const patch = (update: Partial<MapFilters>) => setFilters((current) => ({ ...current, ...update }));

  const row = (place: MapPlace, onMap: boolean) => {
    const counts = tasksByStatus(place.tasks);
    return (
      <tr key={place.key} data-testid={`map-place-${place.key}`}>
        <th scope="row">
          {onMap ? (
            <button type="button" className="link-button" onClick={() => setSelected({ key: place.key })} aria-label={t('map.showOnMap', { name: place.label })}>
              {place.label}
            </button>
          ) : (
            place.label
          )}
          {place.plantType && <span className="badge badge-neutral">{t(`map.plantType.${place.plantType}`)}</span>}
        </th>
        <td>{place.clientId !== null ? <Link to={`/clients/${place.clientId}`}>{place.clientName ?? `#${place.clientId}`}</Link> : '—'}</td>
        <td>{place.addressText || '—'}</td>
        <td className="col-num">{place.tasks.length}</td>
        <td>{place.tasks.length === 0 ? '—' : (['open', 'in_progress', 'paused', 'completed', 'cancelled'] as const).filter((s) => counts[s] > 0).map((s) => `${t(`taskStatus.${s}`)} ${counts[s]}`).join(' · ')}</td>
      </tr>
    );
  };

  const header = (
    <thead>
      <tr>
        <th scope="col">{t('map.col.place')}</th>
        <th scope="col">{t('map.col.client')}</th>
        <th scope="col">{t('map.col.address')}</th>
        <th scope="col" className="col-num">
          {t('map.col.tasks')}
        </th>
        <th scope="col">{t('map.col.status')}</th>
      </tr>
    </thead>
  );

  return (
    <section className="map-page">
      <PageHeader title={t('nav.map')} subtitle={t('map.subtitle')} />
      <div className="toolbar" role="group" aria-label={t('map.filters')}>
        <label className="inline-field">
          <span>{t('nav.clients')}</span>
          <select value={filters.clientId ?? ''} onChange={(e) => patch({ clientId: e.target.value ? Number(e.target.value) : null })} data-testid="map-filter-client">
            <option value="">{t('common.all')}</option>
            {(clients ?? []).map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('nav.projects')}</span>
          <select key={board.data?.projects.length ?? 0} value={filters.projectId ?? ''} onChange={(e) => patch({ projectId: e.target.value ? Number(e.target.value) : null })} data-testid="map-filter-project">
            <option value="">{t('common.all')}</option>
            {(board.data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <Checkbox label={t('map.onlyWithTasks')} checked={filters.onlyWithTasks} onChange={(value) => patch({ onlyWithTasks: value })} />
        <Checkbox label={t('map.openTasksOnly')} checked={filters.openTasksOnly} onChange={(value) => patch({ openTasksOnly: value })} />
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            void board.reload();
            void places.reload();
          }}
          aria-label={t('common.refresh')}
          title={t('common.refresh')}
        >
          <Icon name="refresh" />
        </button>
      </div>

      {error && all.length === 0 ? (
        <ErrorState error={error} onRetry={() => void places.reload()} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          {tilesFailed && (
            <div className="banner banner-info" role="status" data-testid="map-tiles-offline">
              <Icon name="globe" />
              <span>{t('map.tilesOffline')}</span>
            </div>
          )}
          <p className="text-muted text-small" role="status" data-testid="map-summary">
            {t('map.summary', { located: located.length, unlocated: unlocated.length })}
          </p>
          {markers.length === 0 ? (
            <EmptyState>{t('map.noMarkers')}</EmptyState>
          ) : (
            <Suspense fallback={<Loading />}>
              <LeafletMap places={markers} selected={selected} onTilesUnavailable={() => setTilesFailed(true)} />
            </Suspense>
          )}

          <h2 className="map-list-title">{t('map.placesOnMap')}</h2>
          {located.length === 0 ? (
            <p className="text-muted">{t('map.noneLocated')}</p>
          ) : (
            <div className="table-wrap">
              <table className="table" data-testid="map-located">
                {header}
                <tbody>{located.map((place) => row(place, true))}</tbody>
              </table>
            </div>
          )}

          {unlocated.length > 0 && (
            <>
              <h2 className="map-list-title">{t('map.placesWithoutCoords')}</h2>
              <p className="text-muted text-small">{t('map.withoutCoordsHint')}</p>
              <div className="table-wrap">
                <table className="table" data-testid="map-unlocated">
                  {header}
                  <tbody>{unlocated.map((place) => row(place, false))}</tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
