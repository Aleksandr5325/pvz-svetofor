import { apiJson, ApiError, apiResponse, queryPath } from './api.ts';
import type { Pvz } from '../types.ts';

type PointResponse = Omit<Pvz, 'isOpen' | 'regionId' | 'loadPercent'> & {
  region_id: string;
  is_open: boolean;
  load_percent: number | null;
};

export async function fetchPoints(signal: AbortSignal): Promise<Pvz[]> {
  const points = await apiJson<PointResponse[]>('/api/v1/pvz', 'GET', undefined, signal);
  return points.map(({ is_open, load_percent, region_id, ...point }) => ({
    ...point,
    isOpen: is_open,
    loadPercent: load_percent,
    regionId: region_id,
  }));
}

export const operationLabels = { in: 'Приёмка', out: 'Выдача', return: 'Возврат' };
export type OperationKind = keyof typeof operationLabels;
type OperationResult = {
  op_id: string;
  status: 'accepted' | 'duplicate' | 'rejected';
  reason?: string;
};
export function recordOperation(op_id: string, type: OperationKind) {
  return apiJson<OperationResult>('/operations/manual', 'POST', { op_id, type });
}

export type LoadFilters = {
  from: string;
  to: string;
  pvz_id: string;
  region_id: string;
  type: OperationKind | '';
};
export type LoadRow = {
  pvz_id: string;
  date: string;
  hour: number;
  ops: number;
  capacity: number | null;
  load: number | null;
};
export type LoadReport = {
  rows: LoadRow[];
  kpi: { k1: number | null; k2: number | null };
};
export function loadReportPath(filters: LoadFilters, csv = false) {
  return queryPath('/reports/load', { ...filters, ...(csv ? { format: 'csv' } : {}) });
}
export function fetchLoad(path: string, signal: AbortSignal) {
  return apiJson<LoadReport>(path, 'GET', undefined, signal);
}
export async function fetchLoadCsv(filters: LoadFilters) {
  return (await apiResponse(loadReportPath(filters, true))).blob();
}

export type Notification = {
  id: number;
  pvz_id: string;
  hour_start: string;
  threshold: 90 | 100;
  created_at: string;
  acknowledged_at: string | null;
  acknowledgement_comment: string | null;
  reaction_seconds: number | null;
};
export function fetchNotifications(signal: AbortSignal) {
  return apiJson<Notification[]>('/notifications', 'GET', undefined, signal);
}
export function acknowledgeNotification(id: number, comment: string) {
  return apiJson<Notification>(`/notifications/${id}/ack`, 'POST', { comment });
}

export type OverloadHour = { pvz_id: string; hour_start: string };
type OverloadAction = OverloadHour & { measure: string; planned_at: string };
export async function fetchAction(hour: OverloadHour, signal: AbortSignal) {
  try {
    return await apiJson<OverloadAction>(
      queryPath('/overload-actions', hour),
      'GET',
      undefined,
      signal,
    );
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'ACTION_NOT_FOUND'
    )
      return null;
    throw error;
  }
}
export function planAction(hour: OverloadHour, measure: string) {
  return apiJson<OverloadAction>('/overload-actions', 'POST', { ...hour, measure });
}

export function fetchSettings(signal: AbortSignal) {
  return apiJson<{ radius_meters: number }>(
    '/api/v1/network/settings',
    'GET',
    undefined,
    signal,
  );
}

type Candidate = {
  pvz_id: string;
  kind: 'close' | 'open';
  load: number;
  overlap: number;
  reason: string;
};
export function fetchCandidates(path: string, signal: AbortSignal) {
  return apiJson<{ candidates: Candidate[]; has_data: boolean }>(
    path,
    'GET',
    undefined,
    signal,
  );
}
