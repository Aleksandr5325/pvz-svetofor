import { useCallback, useEffect, useState } from 'react';
import { useApiQuery } from './useApiQuery';
import { usePvz } from './usePvz';
import { moscowDate } from '../lib/reportView';
import { fetchLoad, loadReportPath, type LoadFilters } from '../services/monitorApi';
import type { User } from '../types';

export function useLoadReport(user: User, dashboard: boolean) {
  const points = usePvz();
  const key = `load-filters:${user.id}:${dashboard ? 'dashboard' : 'report'}`;
  const [selection, setSelection] = useState<LoadFilters>(() => {
    const today = moscowDate();
    const defaults: LoadFilters = {
      from: today,
      to: today,
      region_id: '',
      pvz_id: '',
      type: '',
    };
    try {
      return { ...defaults, ...JSON.parse(sessionStorage.getItem(key) ?? '{}') };
    } catch {
      return defaults;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(selection));
    } catch {
      /* optional persistence */
    }
  }, [key, selection]);

  const regions = new Map(
    points.items.flatMap((p) => (p.regionId ? [[p.regionId, p.region] as const] : [])),
  );
  const region = regions.has(selection.region_id) ? selection.region_id : '';
  const available = points.items.filter((p) => !region || p.regionId === region);
  const pvz =
    available.find((p) => p.id === selection.pvz_id) ??
    (dashboard ? available[0] : undefined);
  const filters = { ...selection, region_id: region, pvz_id: pvz?.id ?? '' };
  const valid = Boolean(filters.from && filters.to && filters.from <= filters.to);
  const path = valid && !points.error && available.length ? loadReportPath(filters) : '';
  const request = useCallback((signal: AbortSignal) => fetchLoad(path, signal), [path]);
  const report = useApiQuery(path, request, dashboard ? 4000 : undefined);
  return { points, regions, available, filters, valid, report, setSelection };
}
