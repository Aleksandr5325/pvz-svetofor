// Мок-сервис отчётов. Имитирует GET /api/report (часовой отчёт по ПВЗ/периоду)
// и подготовку CSV к выгрузке (в Go может быть /api/report/export).
import { getPvzList, getReportRows } from '../store/mockDb.ts';
import { eachDate } from '../lib/dates.ts';
import type { ReportQuery, ReportRow } from '../types.ts';

// GET /api/report
export async function getReport(query: ReportQuery): Promise<ReportRow[]> {
  const pvz = getPvzList().find((p) => p.id === query.pvzId);
  if (!pvz) return [];
  // Регион сужает выбор ПВЗ на уровне формы; если передан несовпадающий регион — пусто.
  if (query.region && pvz.region !== query.region) return [];
  const rows: ReportRow[] = [];
  for (const date of eachDate(query.from, query.to)) {
    rows.push(...getReportRows(query.pvzId, date));
  }
  rows.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.hour - b.hour,
  );
  // operationType пока не разделяет поток: хранилище считает приём/выдачу/возврат вместе.
  // После появления API сложим суммы и здесь пропишем фильтр по типу.
  return rows;
}

/** Экранирование поля CSV: кавычки удваиваются, если есть разделитель/кавычка/перевод строки. */
function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Числовое форматирование процента: 200, 0, 25 остаются целыми; дробь — с одной цифрой. */
export function formatPercent(value: number | null): string {
  if (value === null) return '';
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

// Подготовка CSV (источник данных — срез экспортируемых rows).
// Формат совпадает с командным эталоном testdata/t1/expected_load.csv:
// pvz_id,date,hour,ops,capacity,load; load — процент с двумя знаками; перевод строк LF.
export function exportCsv(rows: ReportRow[], pvzId: string): string {
  const header = 'pvz_id,date,hour,ops,capacity,load';
  const lines = rows.map((row) =>
    [
      pvzId,
      row.date,
      row.hour,
      row.operations,
      row.capacity,
      row.loadPercent === null ? '' : row.loadPercent.toFixed(2),
    ]
      .map(escapeCsv)
      .join(','),
  );
  return [header, ...lines].join('\n') + '\n';
}
