import { useEffect } from 'react';
import { create } from 'zustand';

export interface Crumb {
  label: string;
  to?: string;
}

export const useBreadcrumbStore = create<{ items: Crumb[] }>(() => ({ items: [] }));

/** Le pagine dichiarano il proprio contesto (es. Clienti › ACME › Progetto › Task). */
export function useBreadcrumbs(items: Crumb[]): void {
  const key = JSON.stringify(items);
  useEffect(() => {
    useBreadcrumbStore.setState({ items: JSON.parse(key) as Crumb[] });
  }, [key]);
}
