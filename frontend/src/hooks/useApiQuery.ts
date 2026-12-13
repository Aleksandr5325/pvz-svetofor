import { useEffect, useState } from 'react';
import { ApiError } from '../services/api';

type QueryState<T> = { key: string; data?: T; error?: string; loading: boolean };

// The request callback must be stable; key identifies the current slice.
export function useApiQuery<T>(
  key: string,
  request: (signal: AbortSignal) => Promise<T>,
  interval?: number,
) {
  const [state, setState] = useState<QueryState<T>>({ key, loading: true });
  const [attempt, setAttempt] = useState(0);
  const reload = () => setAttempt((n) => n + 1);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let running = false;
    let forbidden = false;
    async function read() {
      if (running || forbidden) return;
      running = true;
      try {
        const data = await request(controller.signal);
        if (!controller.signal.aborted) setState({ key, data, loading: false });
      } catch (error) {
        forbidden = error instanceof ApiError && [401, 403].includes(error.status);
        if (!controller.signal.aborted) {
          setState((old) => ({
            key,
            loading: false,
            data: !forbidden && old.key === key ? old.data : undefined,
            error: errorMessage(error),
          }));
        }
      } finally {
        running = false;
      }
    }
    setState((old) => ({
      key,
      loading: true,
      data: old.key === key ? old.data : undefined,
    }));
    void read();
    const timer = interval ? window.setInterval(read, interval) : undefined;
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [key, request, interval, attempt]);
  return {
    ...(state.key === key
      ? state
      : { loading: Boolean(key), data: undefined, error: undefined }),
    reload,
  };
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Не удалось выполнить запрос.';
}
