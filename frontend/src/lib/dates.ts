// Небольшие утилиты работы с датами «YYYY-MM-DD». Без зависимостей, чистая логика.
export function parseDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function toDateString(value: Date): string {
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
export function addDays(date: string, days: number): string {
  const value = parseDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return toDateString(value);
}
/** Диапазон включительно от from до to (обе даты учтены). from <= to. */
export function eachDate(from: string, to: string): string[] {
  const result: string[] = [];
  let current = from;
  while (current <= to) {
    result.push(current);
    if (current === to) break;
    current = addDays(current, 1);
  }
  return result;
}
