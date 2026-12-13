import type { Capacity, Directories, Point, Region, Rule } from './directories';
import { apiJson, apiResponse } from './services/api';

export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  return apiJson<T>(
    path.startsWith('/auth/') || path === '/operations/import' ? path : '/api/v1' + path,
    method,
    body,
  );
}

export async function changeSession(
  path: '/auth/login' | '/auth/logout',
  body?: unknown,
) {
  await apiResponse(path, 'POST', body);
}

export async function readDirectories(): Promise<Directories> {
  const [regions, points] = await Promise.all([
    request<Region[]>('/regions'),
    request<Point[]>('/pvz'),
  ]);
  const details = await Promise.all(
    points.map(async (point) => {
      const path = '/pvz/' + encodeURIComponent(point.id);
      const [schedule, capacity] = await Promise.all([
        request<{ rules: Rule[] }>(path + '/schedule'),
        request<Capacity[]>(path + '/capacity'),
      ]);
      return { id: point.id, rules: schedule.rules, capacity };
    }),
  );
  return {
    regions,
    points,
    schedules: Object.fromEntries(details.map((p) => [p.id, p.rules])),
    capacity: details.flatMap((p) => p.capacity),
  };
}
