import { useMemo } from 'react';
import type { User } from '../types';
import { useLoadReport } from '../hooks/useLoadReport';
import { formatLoadSummary, hourlySlots, loadSummary } from '../lib/reportView';
import { HeatMatrix } from '../components/HeatMatrix';
import { KpiCards } from '../components/KpiCards';
import { LoadFilterFields } from '../components/LoadFilterFields';
import { LoadLegend } from '../components/LoadLegend';
import { RequestError } from '../components/RequestError';
import { Skeleton } from '../components/Skeleton';

export function DashboardPage({ user }: { user: User }) {
  const { points, regions, available, filters, valid, report, setSelection } =
    useLoadReport(user, true);
  const rows = report.data?.rows;
  const cells = useMemo(
    () => (rows ? hourlySlots(rows, filters.from, filters.to) : []),
    [rows, filters.from, filters.to],
  );
  const summary = useMemo(
    () => (rows ? formatLoadSummary(loadSummary(rows)) : null),
    [rows],
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Дашборд ПВЗ</h1>
          <p className="page-sub mb-0">
            Дни × часы (МСК) · автообновление каждые 4 секунды
          </p>
        </div>
      </div>
      <section className="panel-workspace mb-3">
        <LoadFilterFields
          filters={filters}
          regions={regions}
          available={available}
          dashboard
          change={setSelection}
        />
      </section>
      {points.error && <RequestError message={points.error} retry={points.reload} />}
      {report.error && <RequestError message={report.error} retry={report.reload} />}
      {!valid && <p>Укажите корректный период: дата начала не позже даты окончания.</p>}
      {points.loading || (report.loading && !report.data) ? (
        <Skeleton label="Загружаем дашборд…" rows={5} />
      ) : null}
      {!points.loading && !points.error && !available.length && <p>Нет доступных ПВЗ.</p>}
      {report.data && (
        <>
          <KpiCards {...report.data.kpi} />
          <section className="panel-workspace" aria-label="Тепловая матрица">
            {summary && (
              <div className="workspace-bar" role="status">
                {summary}
              </div>
            )}
            <div className="heat-wrap">
              <HeatMatrix cells={cells} />
            </div>
            <LoadLegend />
            <p className="small text-secondary px-3">
              0% — рабочий час без операций; «—» — закрыто; «?» — мощность неизвестна.
            </p>
          </section>
        </>
      )}
    </>
  );
}
