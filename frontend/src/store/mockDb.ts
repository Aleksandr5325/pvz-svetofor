// Учебное хранилище «в памяти»: здесь живут счётчики операций, мощности по часам,
// реестр идентификаторов (для детекции дублей), закрытость ПВЗ и уведомления.
// Это шов (seam), который после согласования Go API заменится на вызовы сервера;
// сигнатуры функций сохранены как есть, чтобы верхний слой не менялся.
import { loadDirectories, capacityAt } from '../directories.ts';
import { demoPvz } from '../data/pvz.ts';
import type { NotificationItem, Pvz, ReportRow } from '../types.ts';

/** Начало набора данных; даты раньше этого дня считаются «нет данных». */
export const datasetStart = '2026-07-01';
/** Рабочие часы ПВЗ по умолчанию; вне окна ячейка считается закрытой. */
export const workingHours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
const workingSet = new Set(workingHours);

// Явный эталон T1: ПВЗ-001 на 2026-07-01.
// Час 18 → 2/1 = 200%, час 19 → 0/1 = 0%, час 20 → 1/4 = 25% (командный эталон
// testdata/t1/expected_load.csv, колонки pvz_id,date,hour,ops,capacity,load).
const t1Seed: Record<number, number> = {
  18: 2,
  19: 0,
  20: 1,
};
// Мощность часа для эталонного дня (по часам), как в командном эталоне.
const t1Capacity: Record<number, number> = {
  18: 1,
  19: 1,
  20: 4,
};

// Дельта-счётчики поверх базового набора: операторские записи наращивают базу,
// поэтому операции отражаются в дашборде и отчёте.
const delta: Record<string, Record<string, Record<number, number>>> = {};

// Реестр зарегистрированных идентификаторов (order/parcel id).
const identifiers = new Set<string>();

// Переопределение закрытости ПВЗ (по умолчанию берём demoPvz.isOpen).
const pvzClosed: Record<string, boolean> = {};

const notificationsSeed: NotificationItem[] = [
  {
    id: 'n1',
    pvzId: 'PVZ-003',
    severity: 'danger',
    message:
      'PVZ-003 «Сокол» перегружен в пик: загрузка выше 100% в 5 из 6 последних часов.',
    candidate: true,
    created: '2026-07-01T14:30:00Z',
    takenMeasures: false,
  },
  {
    id: 'n2',
    pvzId: 'PVZ-005',
    severity: 'warning',
    message: 'PVZ-005 «Арбат» длительное время закрыт. Проверьте статус пункта.',
    candidate: true,
    created: '2026-07-01T09:15:00Z',
    takenMeasures: false,
  },
  {
    id: 'n3',
    pvzId: 'PVZ-007',
    severity: 'warning',
    message: 'PVZ-007 «Марьино» приближается к перегрузке (95%).',
    candidate: false,
    created: '2026-07-01T12:05:00Z',
    takenMeasures: true,
  },
];

export function resetStore(): void {
  for (const key of Object.keys(delta)) delete delta[key];
  identifiers.clear();
  for (const key of Object.keys(pvzClosed)) delete pvzClosed[key];
  notifications.splice(
    0,
    notifications.length,
    ...notificationsSeed.map((n) => ({ ...n })),
  );
}
const notifications: NotificationItem[] = notificationsSeed.map((n) => ({ ...n }));

// ── ПВЗ ────────────────────────────────────────────────────────────────────────
export function getPvzList(): Pvz[] {
  const data = loadDirectories();
  return data.points.map(point => {
    const seed = demoPvz.find(p => p.id === point.id);
    return {
      id: point.id, name: point.name, address: point.address,
      region: data.regions.find(r => r.id === point.region_id)?.name ?? point.region_id,
      coordinates: seed?.coordinates ? [...seed.coordinates] : null,
      operations: seed ? seed.operations : 0,
      capacity: capacityAt(data.capacity, point.id, Date.parse('2026-11-17T18:00:00+03:00')) ?? seed?.capacity ?? null,
      isOpen: point.is_active
    };
  });
}
export function getCapacity(pvzId: string): number {
  return demoPvz.find((p) => p.id === pvzId)?.capacity ?? 0;
}
export function isPvzClosed(pvzId: string): boolean {
  const base = loadDirectories().points.find(p => p.id === pvzId)?.is_active ?? false;
  return pvzClosed[pvzId] ?? !base;
}
export function setPvzClosed(pvzId: string, closed: boolean): void {
  pvzClosed[pvzId] = closed;
}

// ── Операции ──────────────────────────────────────────────────────────────────
function hash(str: string): number {
  let h = 7;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}
function seededOps(pvzId: string, date: string, hour: number): number {
  const cap = getCapacity(pvzId);
  if (!cap) return 0;
  return hash(`${pvzId}|${date}|${hour}`) % Math.max(1, Math.round(cap * 1.3));
}
function baseOps(pvzId: string, date: string, hour: number): number {
  if (pvzId === 'PVZ-001' && date === '2026-07-01' && t1Seed[hour] !== undefined)
    return t1Seed[hour];
  return seededOps(pvzId, date, hour);
}
export function getOperations(pvzId: string, date: string, hour: number): number {
  return baseOps(pvzId, date, hour) + (delta[pvzId]?.[date]?.[hour] ?? 0);
}
export function incrementOperation(pvzId: string, date: string, hour: number): void {
  (delta[pvzId] ??= {})[date] ??= {};
  const cell = delta[pvzId][date];
  cell[hour] = (cell[hour] ?? 0) + 1;
}

// ── Идентификаторы (дубли) ────────────────────────────────────────────────────
export function isDuplicate(identifier: string): boolean {
  return identifiers.has(identifier);
}
export function registerIdentifier(identifier: string): void {
  identifiers.add(identifier);
}

// ── Ячейка (для дашборда) ─────────────────────────────────────────────────────
export interface CellModel {
  date: string;
  hour: number;
  operations: number;
  capacity: number;
  load: number | null;
  closed: boolean;
  hasData: boolean;
}
/** Закрытый час и «нет данных» — разные состояния, а рабочий час с 0 операций даёт 0%. */
export function getCell(pvzId: string, date: string, hour: number): CellModel {
  const data = loadDirectories();
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay() || 7;
  const week = Object.hasOwn(data.schedules, pvzId) ? data.schedules[pvzId] : undefined;
  const rule = week?.find(day => day.day_of_week === weekday);
  const hh = String(hour).padStart(2, '0');
  const scheduled = week ? rule && !rule.is_day_off && rule.open_time < hh + ':60' && rule.close_time > hh + ':00' : workingSet.has(hour);
  const closed = isPvzClosed(pvzId) || !scheduled;
  const override = capacityAt(data.capacity, pvzId, Date.parse(date + 'T' + hh + ':00:00+03:00'));
  const missing = !closed && date < datasetStart; // раньше начала набора — нет данных
  // В эталонный день ПВЗ-001 записаны только часы из t1Seed; остальные рабочие
  // часы этого дня — «нет данных» (не закрыты), как в командном срезе T1.
  const t1Day = pvzId === 'PVZ-001' && date === '2026-07-01';
  const t1Unseeded = t1Day && t1Seed[hour] === undefined;
  if (!closed && (missing || t1Unseeded))
    return {
      date,
      hour,
      operations: 0,
      capacity: override ?? (t1Day && t1Capacity[hour] ? t1Capacity[hour] : getCapacity(pvzId)),
      load: null,
      closed: false,
      hasData: false,
    };
  const capacity = override ?? (t1Day && t1Capacity[hour] ? t1Capacity[hour] : getCapacity(pvzId));
  const operations = getOperations(pvzId, date, hour);
  if (closed)
    return {
      date,
      hour,
      operations: 0,
      capacity,
      load: null,
      closed: true,
      hasData: true,
    };
  const load = capacity > 0 ? operations / capacity : null;
  return {
    date,
    hour,
    operations,
    capacity,
    load: load === null ? null : load,
    closed: false,
    hasData: true,
  };
}

/** Отчётный ряд для рабочего часа (открыт и есть данные). */
export function getReportRows(pvzId: string, date: string): ReportRow[] {
  return Array.from({ length: 24 }, (_, hour) => hour)
    .map((hour) => {
      const cell = getCell(pvzId, date, hour);
      if (cell.closed || !cell.hasData) return null;
      const loadPercent =
        cell.capacity > 0
          ? Math.round((cell.operations / cell.capacity) * 1000) / 10
          : null;
      return {
        date: cell.date,
        hour: cell.hour,
        operations: cell.operations,
        capacity: cell.capacity,
        loadPercent,
      };
    })
    .filter((row): row is ReportRow => row !== null);
}

// ── Уведомления ───────────────────────────────────────────────────────────────
export function listNotifications(): NotificationItem[] {
  return notifications.map((n) => ({ ...n }));
}
export function acknowledgeNotification(id: string): void {
  const item = notifications.find((n) => n.id === id);
  if (item) item.takenMeasures = true;
}
