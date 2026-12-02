import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface AsyncState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (updater: T | ((current: T | undefined) => T | undefined)) => void;
}

/** Caricamento dati con stato loading/error, ricaricabile; ignora le risposte arrivate dopo un nuovo caricamento. */
export function useAsync<T>(loader: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const loaderRef = useRef(loader);
  useLayoutEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loaderRef.current();
      if (id === requestId.current) setDataState(result);
    } catch (err) {
      if (id === requestId.current) setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Hook generico: le dipendenze del caricamento sono indicate dal chiamante; il caricamento (asincrono)
  // aggiorna lo stato loading/error per costruzione.
  /* oxlint-disable react-hooks/exhaustive-deps, react/set-state-in-effect */
  useEffect(() => {
    void reload();
  }, deps);
  /* oxlint-enable react-hooks/exhaustive-deps, react/set-state-in-effect */

  const setData = useCallback((updater: T | ((current: T | undefined) => T | undefined)) => {
    setDataState((current) =>
      typeof updater === 'function' ? (updater as (c: T | undefined) => T | undefined)(current) : updater,
    );
  }, []);

  return { data, error, loading, reload, setData };
}

/** Esegue in parallelo con un limite di concorrenza, mantenendo l'ordine dei risultati. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
