import { formatPercent } from '../lib/reportView';
import { getLoadStatus } from '../lib/load';
import type { LoadRow } from '../services/monitorApi';
import type { Pvz } from '../types';

type DisplayRow = Omit<LoadRow, 'ops'> & { ops: number | null };

export function ReportTable({
  rows,
  points,
  onPlan,
}: {
  rows: DisplayRow[];
  points: Pvz[];
  onPlan?: (row: DisplayRow) => void;
}) {
  const names = new Map(points.map((point) => [point.id, point.name]));
  return (
    <div className="table-responsive table-scroll">
      <table className="table table-hover align-middle mb-0" aria-label="Часовой отчёт">
        <thead>
          <tr>
            <th scope="col">ПВЗ</th>
            <th scope="col">Дата</th>
            <th scope="col">Час (МСК)</th>
            <th scope="col" className="text-end">
              Операции
            </th>
            <th scope="col" className="text-end">
              Мощность
            </th>
            <th scope="col" className="text-end">
              Загрузка
            </th>
            {onPlan && <th scope="col">Меры</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const overloaded = row.load !== null && row.load > 100;
            return (
              <tr
                className={overloaded ? 'table-danger' : undefined}
                key={`${row.pvz_id}:${row.date}:${row.hour}`}
              >
                <td>
                  <span className="pvz-code">{row.pvz_id}</span>
                  {names.has(row.pvz_id) && ` · ${names.get(row.pvz_id)}`}
                </td>
                <td className="tabular">{row.date}</td>
                <td className="tabular">{String(row.hour).padStart(2, '0')}:00</td>
                <td className="text-end tabular">{row.ops ?? '—'}</td>
                <td className="text-end tabular">
                  {row.capacity ?? (row.ops === null ? '—' : 'Неизвестна')}
                </td>
                <td className="text-end fw-semibold tabular">
                  {row.load === null ? (
                    row.ops === null ? (
                      'Закрыто'
                    ) : (
                      'Не рассчитана'
                    )
                  ) : (
                    <span className={`load-badge status-${getLoadStatus(row.load)}`}>
                      {formatPercent(row.load)}
                      {overloaded && ' · Перегрузка'}
                    </span>
                  )}
                </td>
                {onPlan && (
                  <td>
                    {overloaded && (
                      <button
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => onPlan(row)}
                      >
                        Мера по перегрузке
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
