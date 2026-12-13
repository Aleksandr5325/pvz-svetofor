import { fetchPoints } from '../services/monitorApi';
import { useApiQuery } from './useApiQuery';

export function usePvz(interval?: number) {
  const { data, ...query } = useApiQuery('pvz', fetchPoints, interval);
  return { items: data ?? [], ...query };
}
