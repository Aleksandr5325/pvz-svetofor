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
