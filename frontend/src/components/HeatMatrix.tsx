import { getLoadStatus, statusColors } from '../lib/load';
import { formatPercent, type hourlySlots } from '../lib/reportView';

export function HeatMatrix({ cells }: { cells: ReturnType<typeof hourlySlots> }) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const days = cells.filter((cell) => cell.hour === 0);
  return (
    <div className="table-responsive">
      <table
        className="heat-matrix"
        aria-label="Тепловая матрица загрузки по дням и часам"
      >
        <thead>
          <tr>
            <th scope="col" className="heat-corner">
              День / час
            </th>
            {hours.map((hour) => (
              <th scope="col" className="heat-hour" key={hour}>
                {hour}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(({ date }, day) => (
            <tr key={date}>
              <th scope="row" className="heat-date">
                {date}
              </th>
              {cells.slice(day * 24, (day + 1) * 24).map(({ hour, row }) => {
                const label = !row
                  ? 'Закрыто'
                  : row.load === null
                    ? 'Мощность неизвестна'
                    : formatPercent(row.load);
                const css = !row
                  ? 'heat-closed'
                  : row.load === null
                    ? 'heat-missing'
                    : 'heat-fill';
                const description = `${date} ${hour}:00 — ${label}${row ? ` · операций: ${row.ops}` : ''}`;
                return (
                  <td
                    key={hour}
                    className={`heat-cell ${css}`}
                    style={
                      row?.load != null
                        ? { backgroundColor: statusColors[getLoadStatus(row.load)] }
                        : undefined
                    }
                    title={description}
                    aria-label={description}
                  >
                    {!row ? '—' : row.load === null ? '?' : label}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
