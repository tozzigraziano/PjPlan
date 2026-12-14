import { describe, expect, it } from 'vitest';
import type { Client, ClientAddress, Plant } from '../api/types';
import { task } from '../test/factories';
import { buildPlaces, filterPlaces, hasCoordinates, NO_MAP_FILTERS, partitionPlaces } from './mapItems';

const clients: Client[] = [
  { id: 1, name: 'ACME', contacts: null, notes: null, created_at: '', updated_at: '' },
  { id: 2, name: 'Beta', contacts: null, notes: null, created_at: '', updated_at: '' },
];
const address = (overrides: Partial<ClientAddress>): ClientAddress => ({
  id: 1,
  client_id: 1,
  label: 'Sede',
  address: 'Via Roma 1',
  city: 'Torino',
  postal_code: '10100',
  province: 'TO',
  country: 'IT',
  lat: 45.07,
  lng: 7.68,
  notes: null,
  ...overrides,
});
const plant = (overrides: Partial<Plant>): Plant => ({ id: 1, type: 'cliente', client_id: 2, name: 'Stabilimento', address: 'Via Po 3', lat: 44.5, lng: 11.3, notes: null, ...overrides });

describe('hasCoordinates', () => {
  it('requires both finite values within geographic bounds', () => {
    expect(hasCoordinates({ lat: 45, lng: 7 })).toBe(true);
    expect(hasCoordinates({ lat: 0, lng: 0 })).toBe(true); // 0 è una coordinata valida
    expect(hasCoordinates({ lat: null, lng: 7 })).toBe(false);
    expect(hasCoordinates({ lat: 45, lng: null })).toBe(false);
    expect(hasCoordinates({ lat: 91, lng: 7 })).toBe(false);
    expect(hasCoordinates({ lat: 45, lng: -181 })).toBe(false);
    expect(hasCoordinates({ lat: Number.NaN, lng: 7 })).toBe(false);
  });
});

describe('places', () => {
  const addresses = [address({ id: 1 }), address({ id: 2, label: null, address: 'Via Senza 9', lat: null, lng: null }), address({ id: 3, client_id: 2, lat: 41.9, lng: 12.5 })];
  const plants = [plant({ id: 1 }), plant({ id: 2, type: 'sede_aziendale', client_id: null, name: 'Sede centrale', address: null, lat: null, lng: null })];
  const tasks = [
    task({ id: 1, project_id: 1, address_id: 1, status: 'open' }),
    task({ id: 2, project_id: 2, address_id: 1, status: 'completed' }),
    task({ id: 3, project_id: 1, plant_id: 1, status: 'in_progress' }),
    task({ id: 4, project_id: 1, address_id: 2 }),
    task({ id: 5, project_id: 1 }),
  ];
  const places = buildPlaces({ clients, addresses, plants, tasks });

  it('builds one place per address and plant with its tasks and client name', () => {
    expect(places.map((p) => p.key)).toEqual(['address-1', 'address-2', 'address-3', 'plant-1', 'plant-2']);
    expect(places[0]).toMatchObject({ clientName: 'ACME', label: 'Sede', addressText: 'Via Roma 1, 10100 Torino (TO), IT' });
    expect(places[0].tasks.map((t) => t.id)).toEqual([1, 2]);
    expect(places[1].label).toBe('Via Senza 9'); // senza etichetta si usa l'indirizzo
    expect(places[3]).toMatchObject({ plantType: 'cliente', clientName: 'Beta' });
    expect(places[4]).toMatchObject({ plantType: 'sede_aziendale', clientName: null });
  });

  it('partitions places into markers (with coordinates) and a list (without), keeping tasks of the latter', () => {
    const { located, unlocated } = partitionPlaces(places);
    expect(located.map((p) => p.key)).toEqual(['address-1', 'address-3', 'plant-1']);
    expect(unlocated.map((p) => p.key)).toEqual(['address-2', 'plant-2']);
    expect(unlocated[0].tasks.map((t) => t.id)).toEqual([4]);
  });

  it('filters by client, project and open tasks; a project filter keeps only places with its tasks', () => {
    expect(filterPlaces(places, { ...NO_MAP_FILTERS, clientId: 2 }).map((p) => p.key)).toEqual(['address-3', 'plant-1']);
    const project2 = filterPlaces(places, { ...NO_MAP_FILTERS, projectId: 2 });
    expect(project2.map((p) => p.key)).toEqual(['address-1']);
    expect(project2[0].tasks.map((t) => t.id)).toEqual([2]);
    const open = filterPlaces(places, { ...NO_MAP_FILTERS, openTasksOnly: true, onlyWithTasks: true });
    expect(open.map((p) => p.key)).toEqual(['address-1', 'address-2', 'plant-1']);
    expect(open[0].tasks.map((t) => t.id)).toEqual([1]);
    expect(filterPlaces(places, NO_MAP_FILTERS)).toHaveLength(5);
  });
});
