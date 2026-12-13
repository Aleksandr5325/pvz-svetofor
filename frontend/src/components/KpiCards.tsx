import { formatPercent } from '../lib/reportView';

interface Props {
  k1: number | null;
  k2: number | null;
}
function fmt(value: number | null): string {
  return value === null ? '—' : formatPercent(value);
}
export function KpiCards({ k1, k2 }: Props) {
  return (
    <section className="summary-strip summary-strip--2" aria-label="Показатели K1 и K2">
      <div className="summary-cell summary-cell--accent">
        <span className="summary-label">K1 · средняя загрузка 18:00–21:00 МСК</span>
        <strong className="kpi-value">{fmt(k1)}</strong>
      </div>
      <div className="summary-cell summary-cell--overloaded">
        <span className="summary-label">K2 · доля перегруженных часов</span>
        <strong className="kpi-value">{fmt(k2)}</strong>
      </div>
    </section>
  );
}
