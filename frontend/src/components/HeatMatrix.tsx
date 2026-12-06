import type { HourLoad } from '../types';
import { statusColors } from '../lib/load';

// цвет заливки по загрузке (%). Пороги наследуем из statusColors.
function loadColor(percent: number): string {
  if (percent > 100) return statusColors.overloaded;
  if (percent >= 70) return statusColors.busy;
  return statusColors.normal;
}

export function HeatMatrix({
  cells,
  peakHours,
}: {
  cells: HourLoad[];
  peakHours?: Set<string>; // ключи "date:HH:HH+1" подсвечивают окно пика (K1)
}) {
  const dates = [...new Set(cells.map((c) => c.date))].sort();
  const hours = Array.from({ length: 24 }, (_, i) => i);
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
            {hours.map((h) => (
              <th scope="col" key={h} className="heat-hour">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((date) => {
            const day = parseDateLabel(date);
            return (
              <tr key={date}>
                <th scope="row" className="heat-date">
                  <span className="heat-weekday">{day.weekday}</span> {day.num}
                </th>
                {hours.map((h) => {
                  const cell = cells.find((c) => c.date === date && c.hour === h);
                  if (!cell)
                    return (
                      <td
                        key={h}
                        className="heat-cell heat-missing"
                        aria-label={`${date} ${h}:00 нет данных`}
                      >
                        <span aria-hidden="true">·</span>
                      </td>
                    );
                  return (
                    <HeatCell
                      key={h}
                      cell={cell}
                      isPeak={peakHours?.has(`${date}:${h}:${h + 1}`) ?? false}
                    />
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HeatCell({ cell, isPeak }: { cell: HourLoad; isPeak: boolean }) {
  const peak = isPeak ? ' heat-peak' : '';
  const percent = cell.load === null ? null : Math.round(cell.load * 1000) / 10;
  if (cell.closed)
    return (
      <td
        className={`heat-cell heat-closed${peak}`}
        aria-label={`${cell.date} ${cell.hour}:00 закрыто`}
        title="ПВЗ закрыт в этот час"
      >
        <span aria-hidden="true">—</span>
      </td>
    );
  if (!cell.hasData)
    return (
      <td
        className={`heat-cell heat-missing${peak}`}
        aria-label={`${cell.date} ${cell.hour}:00 нет данных`}
        title="Нет данных"
      >
        <span aria-hidden="true">·</span>
      </td>
    );
  const pct = percent === null ? null : Math.max(0, percent);
  if (pct === null)
    return (
      <td
        className={`heat-cell${peak}`}
        aria-label={`${cell.date} ${cell.hour}:00 загрузка не рассчитана`}
        title={`${cell.hour}:00 — нет расчёта`}
      />
    );
  if (pct === 0)
    return (
      <td
        className={`heat-cell heat-zero${peak}`}
        aria-label={`${cell.date} ${cell.hour}:00 загрузка 0%`}
        title={`${cell.hour}:00 — 0%`}
      >
        0
      </td>
    );
  return (
    <td
      className={`heat-cell heat-fill${peak}`}
      style={{ backgroundColor: loadColor(pct) }}
      aria-label={`${cell.date} ${cell.hour}:00 загрузка ${pct}%`}
      title={`${cell.hour}:00 — ${pct}%`}
    >
      {pct}
    </td>
  );
}

function parseDateLabel(date: string): { weekday: string; num: string } {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getUTCDay()];
  return { weekday, num: date.slice(5) };
}
