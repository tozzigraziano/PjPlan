import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { TASK_STATUSES } from '../../api/types';
import { useI18n, type Translate } from '../../i18n';
import { formatDate } from '../../lib/dates';
import { tasksByStatus } from '../../lib/dashboard';
import type { MapPlace } from '../../lib/mapItems';

// I bundler non risolvono i percorsi relativi delle icone predefinite di Leaflet: si indicano gli asset importati.
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

// Tile OpenStreetMap (richiedono Internet); l'URL è configurabile, ad esempio per un server di tile interno.
const TILE_URL = (import.meta.env.VITE_MAP_TILE_URL as string | undefined) ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined) ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const DEFAULT_CENTER: L.LatLngTuple = [42.5, 12.5];
const POPUP_TASKS = 8;

interface LeafletMapProps {
  places: readonly (MapPlace & { lat: number; lng: number })[];
  /** Nuovo oggetto a ogni richiesta: richiedere due volte lo stesso luogo riapre il popup. */
  selected: { key: string } | null;
  onTilesUnavailable: () => void;
}

const OPEN = (status: string) => status !== 'completed' && status !== 'cancelled';

/** Contenuto del popup costruito con nodi DOM e textContent (nessun HTML da dati); i link usano il router dell'app. */
function buildPopup(place: MapPlace, t: Translate, lang: string, go: (path: string) => void): HTMLElement {
  const root = document.createElement('div');
  root.className = 'map-popup';
  const link = (text: string, path: string) => {
    const anchor = document.createElement('a');
    anchor.textContent = text;
    anchor.href = path;
    anchor.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      go(path);
    });
    return anchor;
  };
  const line = (...nodes: (Node | string)[]) => {
    const p = document.createElement('p');
    p.append(...nodes);
    root.append(p);
    return p;
  };
  const title = document.createElement('strong');
  title.textContent = place.label;
  line(title);
  if (place.plantType) line(t(`map.plantType.${place.plantType}`));
  if (place.clientName && place.clientId !== null) line(t('map.client'), ': ', link(place.clientName, `/clients/${place.clientId}`));
  if (place.addressText) line(place.addressText);

  const counts = tasksByStatus(place.tasks);
  if (place.tasks.length === 0) {
    line(t('map.noTasks'));
  } else {
    line(t('map.taskCount', { count: place.tasks.length }), ' · ', TASK_STATUSES.filter((s) => counts[s] > 0).map((s) => `${t(`taskStatus.${s}`)}: ${counts[s]}`).join(', '));
    const list = document.createElement('ul');
    for (const task of place.tasks.slice(0, POPUP_TASKS)) {
      const item = document.createElement('li');
      item.append(link(task.name, `/projects/${task.project_id}/tasks/${task.id}`), ` (${t(`taskStatus.${task.status}`)}${task.due_date ? `, ${formatDate(task.due_date, lang)}` : ''})`);
      list.append(item);
    }
    root.append(list);
    if (place.tasks.length > POPUP_TASKS) line(t('map.moreTasks', { count: place.tasks.length - POPUP_TASKS }));
    const projectIds = [...new Set(place.tasks.map((task) => task.project_id))];
    if (projectIds.length === 1) line(link(t('map.openProject'), `/projects/${projectIds[0]}`));
  }
  return root;
}

/**
 * Mappa Leaflet 1.9.4 con un marcatore per luogo dotato di coordinate (indirizzi dei clienti: icona predefinita; sedi:
 * quadrato). Questo modulo (e il CSS di Leaflet) è caricato in modo lazy dalla pagina Mappa. Se i tile non si caricano
 * (offline) la pagina lo segnala e i marcatori restano utilizzabili.
 */
export default function LeafletMap({ places, selected, onTilesUnavailable }: LeafletMapProps) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const tilesFailed = useRef(false);
  const onTilesRef = useRef(onTilesUnavailable);
  useEffect(() => {
    onTilesRef.current = onTilesUnavailable;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const map = L.map(container, { center: DEFAULT_CENTER, zoom: 5, scrollWheelZoom: false });
    const tiles = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION });
    tiles.on('tileerror', () => {
      if (tilesFailed.current) return;
      tilesFailed.current = true;
      onTilesRef.current();
    });
    tiles.addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const markers = markersRef.current;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markers.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const place of places) {
      const open = place.tasks.filter((task) => OPEN(task.status)).length;
      const title = `${place.label} — ${t('map.openTasks', { count: open })}`;
      const icon = place.kind === 'plant' ? L.divIcon({ className: 'map-plant-icon', iconSize: [20, 20], iconAnchor: [10, 10] }) : new L.Icon.Default();
      const marker = L.marker([place.lat, place.lng], { icon, title, alt: title, keyboard: true });
      marker.bindPopup(buildPopup(place, t, lang, (path) => void navigate(path)), { maxWidth: 320 });
      marker.addTo(layer);
      markersRef.current.set(place.key, marker);
    }
    if (places.length > 0) map.fitBounds(L.latLngBounds(places.map((place) => [place.lat, place.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 14 });
  }, [places, t, lang, navigate]);

  useEffect(() => {
    const marker = selected ? markersRef.current.get(selected.key) : undefined;
    if (marker && mapRef.current) {
      mapRef.current.setView(marker.getLatLng(), Math.max(mapRef.current.getZoom(), 12));
      marker.openPopup();
    }
  }, [selected]);

  return <div ref={containerRef} className="map-container" role="region" aria-label={t('map.mapLabel')} data-testid="leaflet-map" />;
}
