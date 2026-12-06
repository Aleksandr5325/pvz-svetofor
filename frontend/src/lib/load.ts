import type { Pvz, LoadStatus } from '../types.ts';
export const statusLabels: Record<LoadStatus, string> = {
  normal: 'Нормальная',
  busy: 'Повышенная',
  overloaded: 'Перегрузка',
  closed: 'Закрыт',
  unknown: 'Нет данных',
};
export const statusColors: Record<LoadStatus, string> = {
  normal: '#25834c',
  busy: '#a66b00',
  overloaded: '#c43d3d',
  closed: '#697581',
  unknown: '#697581',
};
export function getLoad(pvz: Pvz): number | null {
  if (
    pvz.capacity === null ||
    pvz.capacity <= 0 ||
    !Number.isFinite(pvz.capacity) ||
    pvz.operations === null ||
    pvz.operations < 0 ||
    !Number.isFinite(pvz.operations)
  )
    return null;
  return pvz.operations / pvz.capacity;
}
export function getStatus(pvz: Pvz): LoadStatus {
  if (!pvz.isOpen) return 'closed';
  const load = getLoad(pvz);
  if (load === null) return 'unknown';
  if (load > 1) return 'overloaded';
  if (load >= 0.7) return 'busy';
  return 'normal';
}
export function formatLoad(pvz: Pvz): string {
  const load = getLoad(pvz);
  return !pvz.isOpen || load === null
    ? '—'
    : `${(load * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`;
}
export function filterPvz(
  items: Pvz[],
  query: string,
  region: string,
  status: string,
): Pvz[] {
  const text = query.trim().toLocaleLowerCase('ru-RU');
  return items.filter(
    (p) =>
      (!text ||
        `${p.id} ${p.name} ${p.address}`.toLocaleLowerCase('ru-RU').includes(text)) &&
      (!region || p.region === region) &&
      (!status || getStatus(p) === status),
  );
}

export function sortPvz(items: Pvz[], sort: 'id' | 'load'): Pvz[] {
  return [...items].sort((first, second) => {
    if (sort === 'load') {
      const firstLoad = first.isOpen ? (getLoad(first) ?? -1) : -1;
      const secondLoad = second.isOpen ? (getLoad(second) ?? -1) : -1;
      if (firstLoad !== secondLoad) return secondLoad - firstLoad;
    }
    return first.id.localeCompare(second.id);
  });
}
