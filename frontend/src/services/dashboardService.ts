// Мок-сервис дашборда. Имитирует GET /api/dashboard (ячейки дни×часы + K1/K2).
import { getCell } from '../store/mockDb.ts';
import { eachDate } from '../lib/dates.ts';
import type { DashboardData, HourLoad } from '../types.ts';

// GET /api/dashboard
export async function getDashboard(
  pvzId: string,
  from: string,
  to: string,
): Promise<DashboardData> {
  const cells: HourLoad[] = [];
  for (const date of eachDate(from, to)) {
    for (let hour = 0; hour < 24; hour++) cells.push(getCell(pvzId, date, hour));
  }
  cells.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.hour - b.hour,
  );

  const open = cells.filter((c) => c.hasData && !c.closed && c.load !== null);

  // K1: средняя загрузка в пик — максимальное среднее по скользящему окну из двух
  // соседних часов одного дня среди открытых часов с данными (в процентах).
  let best: number | null = null;
  for (let i = 0; i + 1 < open.length; i++) {
    const a = open[i];
    const b = open[i + 1];
    if (a.date !== b.date || b.hour !== a.hour + 1) continue;
    const mean = ((a.load as number) + (b.load as number)) / 2;
    best = best === null ? mean : Math.max(best, mean);
  }
  // K2: доля перегруженных часов (load > 1) среди открытых часов с данными.
  const overloaded = open.filter((c) => (c.load as number) > 1).length;
  const k2 = open.length > 0 ? (overloaded / open.length) * 100 : null;

  return {
    cells,
    k1: best === null ? null : Math.round(best * 1000) / 10,
    k2: k2 === null ? null : Math.round(k2 * 10) / 10,
  };
}
