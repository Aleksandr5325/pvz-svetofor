import type { Pvz } from '../types';
import { getStatus } from '../lib/load';
export function PvzSummary({ visible, loading }: { visible: Pvz[]; loading: boolean }) {
  const overloaded = visible.filter((p) => getStatus(p) === 'overloaded').length;
  const closed = visible.filter((p) => !p.isOpen).length;
  const cells: { label: string; value: number; tone: string; danger: boolean }[] = [
    { label: 'ПВЗ в выборке', value: visible.length, tone: 'normal', danger: false },
    {
      label: 'Перегружены',
      value: overloaded,
      tone: 'overloaded',
      danger: !loading && overloaded > 0,
    },
    { label: 'Закрыты', value: closed, tone: 'closed', danger: false },
  ];
  return (
    <section className="summary-strip" aria-label="Сводка по выбранным ПВЗ">
      {cells.map((cell) => (
        <div
          className={`summary-cell${!loading && cell.value > 0 ? ` summary-cell--${cell.tone}` : ''}`}
          key={cell.label}
        >
          <span className="summary-label">{cell.label}</span>
          <strong className={`kpi-value${cell.danger ? ' kpi-value--danger' : ''}`}>
            {loading ? '—' : cell.value}
          </strong>
        </div>
      ))}
    </section>
  );
}
