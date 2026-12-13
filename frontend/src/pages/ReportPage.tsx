import { useMemo, useState } from 'react';
import type { User } from '../types';
import { useLoadReport } from '../hooks/useLoadReport';
import { errorMessage } from '../hooks/useApiQuery';
import { hourlySlots, reportHourStart } from '../lib/reportView';
import { fetchLoadCsv, type OverloadHour } from '../services/monitorApi';
import { KpiCards } from '../components/KpiCards';
import { LoadFilterFields } from '../components/LoadFilterFields';
import { OverloadMeasure } from '../components/OverloadMeasure';
import { ReportTable } from '../components/ReportTable';
import { RequestError } from '../components/RequestError';
import { Skeleton } from '../components/Skeleton';

export function ReportPage({ user }: { user: User }) {
  const { points, regions, available, filters, valid, report, setSelection } =
    useLoadReport(user, false);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [csv, setCsv] = useState<{ pending: boolean; error?: string }>({
    pending: false,
  });
  const [action, setAction] = useState<OverloadHour>();
  const rows = report.data?.rows;
  const displayRows = useMemo(() => {
    if (!rows) return [];
    if (!includeClosed || !filters.pvz_id) return rows;
    return hourlySlots(rows, filters.from, filters.to).map(
      ({ date, hour, row }) =>
        row ?? {
          date,
          hour,
          pvz_id: filters.pvz_id,
          ops: null,
          capacity: null,
          load: null,
        },
    );
  }, [rows, includeClosed, filters.from, filters.to, filters.pvz_id]);

  async function download() {
    setCsv({ pending: true });
    try {
      const url = URL.createObjectURL(await fetchLoadCsv(filters));
      const link = document.createElement('a');
      link.href = url;
      link.download = `load-${filters.from}-${filters.to}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCsv({ pending: false });
    } catch (reason) {
      setCsv({ pending: false, error: errorMessage(reason) });
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Отчёт по загрузке</h1>
          <p className="page-sub mb-0">Почасовая загрузка пунктов выдачи</p>
        </div>
        <button
          className="btn btn-outline-secondary"
          onClick={() => void download()}
          disabled={!report.data || csv.pending}
        >
          {csv.pending ? 'Скачиваем…' : 'Скачать CSV'}
        </button>
      </div>
      {csv.error && (
        <RequestError
          message={csv.error}
          retry={report.data && !csv.pending ? () => void download() : undefined}
        />
      )}
      <section className="panel-workspace mb-3" aria-label="Фильтры отчёта">
        <LoadFilterFields
          filters={filters}
          regions={regions}
          available={available}
          dashboard={false}
          change={(next) => {
            setAction(undefined);
            setSelection(next);
          }}
        />
        <div className="workspace-bar">
          <label>
            <input
              type="checkbox"
              className="form-check-input me-2"
              checked={includeClosed}
              disabled={!filters.pvz_id}
              onChange={(e) => setIncludeClosed(e.target.checked)}
            />
            Показать закрытые часы
          </label>
          <span className="small text-secondary">
            В CSV входят только рабочие часы. Для показа закрытых часов выберите ПВЗ.
          </span>
        </div>
      </section>
      {points.error && <RequestError message={points.error} retry={points.reload} />}
      {report.error && <RequestError message={report.error} retry={report.reload} />}
      {!valid && <p>Укажите корректный период: дата начала не позже даты окончания.</p>}
      {!points.loading && !points.error && !available.length && <p>Нет доступных ПВЗ.</p>}
      {points.loading || (report.loading && !report.data) ? (
        <Skeleton label="Считаем…" rows={5} />
      ) : null}
      {report.data && <KpiCards {...report.data.kpi} />}
      {action && (
        <OverloadMeasure
          key={`${action.pvz_id}:${action.hour_start}`}
          hour={action}
          onClose={() => setAction(undefined)}
        />
      )}
      {report.data && (
        <section className="panel-workspace" aria-label="Отчёт">
          {displayRows.length ? (
            <ReportTable
              rows={displayRows}
              points={points.items}
              onPlan={
                user.role === 'supervisor'
                  ? (row) => {
                      if (row.ops === null) return;
                      setAction({
                        pvz_id: row.pvz_id,
                        hour_start: reportHourStart({ ...row, ops: row.ops }),
                      });
                      requestAnimationFrame(() =>
                        document
                          .getElementById('overload-measure')
                          ?.scrollIntoView({ block: 'nearest' }),
                      );
                    }
                  : undefined
              }
            />
          ) : (
            <p className="workspace-body mb-0">За выбранный период нет рабочих часов.</p>
          )}
        </section>
      )}
    </>
  );
}
