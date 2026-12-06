import { useCallback, useEffect, useState } from 'react';
import type { Pvz } from '../types';
import { getPvz } from '../services/pvzService';

export function usePvz() {
  const [items, setItems] = useState<Pvz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState(0);
  const reload = useCallback(() => setRequestId((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    async function loadPvz() {
      try {
        const result = await getPvz(controller.signal);
        if (!controller.signal.aborted) setItems(result);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Не удалось получить ПВЗ');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadPvz();
    return () => controller.abort();
  }, [requestId]);

  return { items, loading, error, reload };
}
