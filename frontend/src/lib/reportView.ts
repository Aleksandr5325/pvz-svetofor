import type { LoadRow } from '../services/monitorApi.ts';
import { eachDate } from './dates.ts';

export const reportTimeZone = 'Europe/Moscow';
export function moscowDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: reportTimeZone }).format(date);
}

export function formatPercent(value: number) {
  return `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%`;
}

export function moscowTime(timestamp: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: reportTimeZone,
  }).format(new Date(timestamp));
}

export function reportHourStart(row: LoadRow) {
  // Report dates and hours are already Moscow wall time; do not use browser timezone.
  return `${row.date}T${String(row.hour).padStart(2, '0')}:00:00+03:00`;
}

// Go returns working hours only; a present row with null load still denotes an open hour.
export function hourlySlots(rows: LoadRow[], from: string, to: string) {
  const indexed = new Map(rows.map((row) => [`${row.date}:${row.hour}`, row]));
  return eachDate(from, to).flatMap((date) =>
    Array.from({ length: 24 }, (_, hour) => ({
      date,
      hour,
      row: indexed.get(`${date}:${hour}`),
    })),
  );
}

export type LoadSummary = {
  overloadedHours: number;
  maxLoad: number | null;
  peakHour: number | null;
  peakDayKind: 'по будням' | 'по выходным' | null;
};

// Сводка по рабочим часам: ровно 100% перегрузкой не считается.
export function loadSummary(rows: LoadRow[]): LoadSummary {
  const known = rows.filter((row) => row.load !== null);
  const overloadedHours = known.filter((row) => (row.load as number) > 100).length;
  if (!known.length)
    return { overloadedHours, maxLoad: null, peakHour: null, peakDayKind: null };
  let peak = known[0];
  for (const row of known) if ((row.load as number) > (peak.load as number)) peak = row;
  const maxLoad = peak.load as number;
  const peakDays = known.filter((row) => row.load === maxLoad);
  const weekdays = peakDays.map((row) => {
    const day = new Date(`${row.date}T00:00:00Z`).getUTCDay();
    return day !== 0 && day !== 6;
  });
  const peakDayKind = weekdays.every(Boolean)
    ? 'по будням'
    : weekdays.every((w) => !w)
      ? 'по выходным'
      : null;
  return { overloadedHours, maxLoad, peakHour: peak.hour, peakDayKind };
}

export function formatLoadSummary(summary: LoadSummary): string {
  const hours = `${summary.overloadedHours} перегруженных часов`;
  if (summary.maxLoad === null || summary.peakHour === null)
    return `${hours} · данных о загрузке нет`;
  const peak = `пик ${formatPercent(summary.maxLoad)} в ${String(summary.peakHour).padStart(2, '0')}:00`;
  return `${hours} · ${peak}${summary.peakDayKind ? ` ${summary.peakDayKind}` : ''}`;
}
