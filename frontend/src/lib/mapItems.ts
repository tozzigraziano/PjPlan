// Mappa attività: luoghi (indirizzi dei clienti e sedi) con i task che vi si svolgono, divisi tra luoghi con
// coordinate (marcatori) e senza (elenco). I luoghi derivano solo dai dati esistenti: nessuna geocodifica.
import type { Client, ClientAddress, Plant, PlantType, Task } from '../api/types';
import { formatAddress } from './format';

export interface MapPlace {
  key: string;
  kind: 'address' | 'plant';
  id: number;
  clientId: number | null;
  clientName: string | null;
  label: string;
  addressText: string;
  plantType: PlantType | null;
  lat: number | null;
  lng: number | null;
  /** Task con address_id / plant_id che puntano al luogo. */
  tasks: Task[];
}

/** Coordinate utilizzabili: entrambe presenti, finite e nei limiti geografici. */
export function hasCoordinates(place: { lat: number | null; lng: number | null }): place is { lat: number; lng: number } {
  const { lat, lng } = place;
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

interface PlaceSources {
  clients: readonly Client[];
  addresses: readonly ClientAddress[];
  plants: readonly Plant[];
  tasks: readonly Task[];
}

export function buildPlaces({ clients, addresses, plants, tasks }: PlaceSources): MapPlace[] {
  const clientName = new Map(clients.map((client) => [client.id, client.name]));
  const tasksByAddress = new Map<number, Task[]>();
  const tasksByPlant = new Map<number, Task[]>();
  for (const task of tasks) {
    if (task.address_id !== null) tasksByAddress.set(task.address_id, [...(tasksByAddress.get(task.address_id) ?? []), task]);
    if (task.plant_id !== null) tasksByPlant.set(task.plant_id, [...(tasksByPlant.get(task.plant_id) ?? []), task]);
  }
  const places: MapPlace[] = [
    ...addresses.map<MapPlace>((address) => ({
      key: `address-${address.id}`,
      kind: 'address',
      id: address.id,
      clientId: address.client_id,
      clientName: clientName.get(address.client_id) ?? null,
      label: address.label ?? address.address,
      addressText: formatAddress(address),
      plantType: null,
      lat: address.lat,
      lng: address.lng,
      tasks: tasksByAddress.get(address.id) ?? [],
    })),
    ...plants.map<MapPlace>((plant) => ({
      key: `plant-${plant.id}`,
      kind: 'plant',
      id: plant.id,
      clientId: plant.client_id,
      clientName: plant.client_id !== null ? (clientName.get(plant.client_id) ?? null) : null,
      label: plant.name,
      addressText: plant.address ?? '',
      plantType: plant.type,
      lat: plant.lat,
      lng: plant.lng,
      tasks: tasksByPlant.get(plant.id) ?? [],
    })),
  ];
  return places;
}

export interface MapFilters {
  clientId: number | null;
  projectId: number | null;
  /** Solo luoghi con almeno un task (dopo il filtro sul progetto). */
  onlyWithTasks: boolean;
  /** Nasconde i task completati/annullati (conteggi e popup). */
  openTasksOnly: boolean;
}

export const NO_MAP_FILTERS: MapFilters = { clientId: null, projectId: null, onlyWithTasks: false, openTasksOnly: false };

/** Applica i filtri ai luoghi; i task di ogni luogo sono ristretti a progetto e stato richiesti. */
export function filterPlaces(places: readonly MapPlace[], filters: MapFilters): MapPlace[] {
  return places
    .filter((place) => filters.clientId === null || place.clientId === filters.clientId)
    .map((place) => ({
      ...place,
      tasks: place.tasks.filter(
        (task) =>
          (filters.projectId === null || task.project_id === filters.projectId) &&
          (!filters.openTasksOnly || (task.status !== 'completed' && task.status !== 'cancelled')),
      ),
    }))
    .filter((place) => (!filters.onlyWithTasks && filters.projectId === null) || place.tasks.length > 0);
}

export interface PartitionedPlaces {
  located: MapPlace[];
  unlocated: MapPlace[];
}

export function partitionPlaces(places: readonly MapPlace[]): PartitionedPlaces {
  return { located: places.filter(hasCoordinates), unlocated: places.filter((place) => !hasCoordinates(place)) };
}
