import { useCallback, useEffect, useState } from 'react';
import type { Store } from '../types';
import { api } from './api';

export function useMyStore() {
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const rows = await api.myStores();
    setStore(rows[0] ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .myStores()
      .then((rows) => {
        if (active) setStore(rows[0] ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { store, loading, reload };
}
