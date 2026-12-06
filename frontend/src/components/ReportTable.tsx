import type { ReportRow } from '../types';
import { formatPercent } from '../services/reportService';

export function ReportTable({ rows }: { rows: ReportRow[] }) {
  return (
    <div className="table-responsive table-scroll">
      <table className="table table-hover align-middle mb-0" aria-label="Часовой отчёт">
        <caption className="visually-hidden">
          Дата, час, операции, мощность и загрузка в процентах
        </caption>
        <thead>
          <tr>
            <th scope="col">Дата</th>
            <th scope="col" className="text-end">
              Час
            </th>
            <th scope="col" className="text-end">
              Операции
            </th>
            <th scope="col" className="text-end">
              Мощность
            </th>
            <th scope="col" className="text-end">
              Загрузка
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.date}-${row.hour}`}>
              <td className="tabular">{row.date}</td>
              <td className="text-end tabular">{row.hour}:00</td>
              <td className="text-end tabular">{row.operations}</td>
              <td className="text-end tabular">{row.capacity}</td>
              <td className="text-end fw-semibold tabular">
                {row.loadPercent === null ? (
                  <span className="text-secondary">—</span>
                ) : (
                  <span className={`load-badge ${loadClass(row.loadPercent)}`}>
                    <span aria-hidden="true" className="status-dot" />
                    {formatPercent(row.loadPercent)}%
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function loadClass(percent: number): string {
  if (percent > 100) return 'status-overloaded';
  if (percent >= 70) return 'status-busy';
  return 'status-normal';
}
