import { useEffect } from 'react';
import { create } from 'zustand';
import { clientsApi, resourcesApi, resourceTypesApi, usersApi } from '../api/endpoints';
import type { Client, Resource, ResourceType, User } from '../api/types';
import { SECTION } from '../lib/permissions';
import { useAuthStore, useCan } from './auth';

// Anagrafiche usate da più schermate (select, nomi): caricate una volta e invalidate dopo le modifiche.
interface Lookups {
  users?: User[];
  resources?: Resource[];
  resourceTypes?: ResourceType[];
  clients?: Client[];
}

type LookupKey = keyof Lookups;

const loaders: { [K in LookupKey]-?: () => Promise<NonNullable<Lookups[K]>> } = {
  users: usersApi.list,
  resources: () => resourcesApi.list(),
  resourceTypes: resourceTypesApi.list,
  clients: () => clientsApi.list(),
};

const pending = new Map<LookupKey, Promise<unknown>>();

interface LookupState extends Lookups {
  load: (key: LookupKey, force?: boolean) => Promise<void>;
  invalidate: (key: LookupKey) => void;
  reset: () => void;
}

export const useLookupStore = create<LookupState>((set, get) => ({
  load: async (key, force = false) => {
    if (!force && get()[key] !== undefined) return;
    if (!pending.has(key)) {
      pending.set(
        key,
        loaders[key]()
          .then((value) => set({ [key]: value } as Partial<Lookups>))
          .catch(() => set({ [key]: [] } as Partial<Lookups>))
          .finally(() => pending.delete(key)),
      );
    }
    await pending.get(key);
  },
  invalidate: (key) => {
    if (get()[key] !== undefined) void get().load(key, true);
  },
  reset: () => set({ users: undefined, resources: undefined, resourceTypes: undefined, clients: undefined }),
}));

// Al cambio di utente (login/logout) le anagrafiche in cache non sono più valide
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useLookupStore.getState().reset();
});

const SECTION_OF: Record<LookupKey, string> = {
  users: SECTION.users,
  resources: SECTION.resources,
  resourceTypes: SECTION.resourceTypes,
  clients: SECTION.clients,
};

const EMPTY: never[] = [];

/** Elenco in cache (vuoto se l'utente non ha il permesso di lettura della sezione). */
export function useLookup<K extends LookupKey>(key: K): NonNullable<Lookups[K]> | undefined {
  const allowed = useCan(SECTION_OF[key]);
  const value = useLookupStore((state) => state[key]);
  const load = useLookupStore((state) => state.load);
  useEffect(() => {
    if (allowed) void load(key);
  }, [allowed, key, load]);
  if (!allowed) return EMPTY as unknown as NonNullable<Lookups[K]>;
  return value as NonNullable<Lookups[K]> | undefined;
}

export const resourceName = (resource: Pick<Resource, 'first_name' | 'last_name'> | undefined | null): string =>
  resource ? `${resource.first_name} ${resource.last_name}` : '—';
