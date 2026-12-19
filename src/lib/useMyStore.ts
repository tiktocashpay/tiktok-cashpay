import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Store } from '../types';
import { api } from './api';
import { pickStore } from './storeSelection';

export function useMyStore() {
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get('store');
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const rows = await api.myStores();
    setStore(pickStore(rows, requestedId));
  }, [requestedId]);

  useEffect(() => {
    let active = true;
    api
      .myStores()
      .then((rows) => {
        if (active) setStore(pickStore(rows, requestedId));
      })
      .catch(() => {
        if (active) setStore(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestedId]);

  return { store, loading, reload };
}
