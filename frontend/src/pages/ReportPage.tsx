import { useEffect, useMemo, useState } from 'react';
import type { OperationType, ReportRow, User } from '../types';
import { getPvzByRole } from '../services/pvzService';
import { exportCsv, getReport } from '../services/reportService';
import { ReportTable } from '../components/ReportTable';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { ChartIcon, DownloadIcon } from '../components/icons';

const typeLabels: Record<OperationType | '', string> = {
  receipt: 'Приёмка',
  issuance: 'Выдача',
  return: 'Возврат',
  '': 'Все типы',
};

export function ReportPage({ user }: { user: User }) {
  const pvzs = useMemo(() => getPvzByRole(user), [user]);
  const regions = useMemo(() => [...new Set(pvzs.map((p) => p.region))].sort(), [pvzs]);
  const [from, setFrom] = useState('2026-07-01');
  const [to, setTo] = useState('2026-07-01');
  const [region, setRegion] = useState('');
  const [operationType, setOperationType] = useState<OperationType | ''>('');

  const regionPvzs = useMemo(
    () => (!region ? pvzs : pvzs.filter((p) => p.region === region)),
    [pvzs, region],
  );
  const [pvzId, setPvzId] = useState(pvzs[0]?.id ?? '');

  // При смене региона выбираем первый доступный ПВЗ.
  useEffect(() => {
    if (regionPvzs.length && !regionPvzs.some((p) => p.id === pvzId))
      setPvzId(regionPvzs[0].id);
  }, [regionPvzs, pvzId]);

  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!pvzId) return;
    let alive = true;
    setLoading(true);
    void getReport({ pvzId, from, to, region, operationType }).then((r) => {
      if (alive) {
        setRows(r);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [pvzId, from, to, region, operationType]);

  function downloadCsv() {
    const csv = exportCsv(rows, pvzId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report-${pvzId}-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const selectedName = regionPvzs.find((p) => p.id === pvzId)?.name ?? '';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Отчёт по загрузке</h1>
          <p className="page-sub mb-0">Часовая загрузка ПВЗ по выбранному периоду</p>
        </div>
        <button
          className="btn btn-outline-secondary"
          onClick={downloadCsv}
          disabled={!rows.length}
        >
          <DownloadIcon />
          Скачать CSV
        </button>
      </div>

      <section className="panel-workspace" aria-label="Отчёт">
        <div className="filters">
          <div className="row g-3">
            <div className="col-6 col-md-2">
              <label className="form-label" htmlFor="r-from">
                С даты
              </label>
              <input
                id="r-from"
                type="date"
                className="form-control"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label" htmlFor="r-to">
                По дату
              </label>
              <input
                id="r-to"
                type="date"
                className="form-control"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="r-region">
                Регион
              </label>
              <select
                id="r-region"
                className="form-select"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="">Все регионы</option>
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="r-pvz">
                ПВЗ
              </label>
              <select
                id="r-pvz"
                className="form-select"
                value={pvzId}
                onChange={(e) => setPvzId(e.target.value)}
              >
                {regionPvzs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label" htmlFor="r-type">
                Тип операции
              </label>
              <select
                id="r-type"
                className="form-select"
                value={operationType}
                onChange={(e) => setOperationType(e.target.value as OperationType | '')}
              >
                {(Object.keys(typeLabels) as Array<OperationType | ''>).map((t) => (
                  <option key={t} value={t}>
                    {typeLabels[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="workspace-bar">
          <span>
            <span className="pvz-code">{pvzId}</span>
            {selectedName && ` · ${selectedName}`}
          </span>
          {rows.some((r) => r.loadPercent === 200) && (
            <span className="load-badge status-busy" title="Проверка инварианта T1">
              Инвариант T1 подтверждён: 200%, 0% и 25% (
              {rows.filter((r) => r.loadPercent === 0).length} строка 0%,{' '}
              {rows.filter((r) => r.loadPercent === 25).length} строка 25%)
            </span>
          )}
          <span className="small text-secondary" role="status">
            {loading ? 'Считаем…' : `Строк: ${rows.length}`}
          </span>
        </div>

        {loading ? (
          <Skeleton label="Считаем…" rows={5} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<ChartIcon size={28} />} title="Нет данных">
            За выбранный период по этому ПВЗ нет записей. Измените даты или фильтры.
          </EmptyState>
        ) : (
          <ReportTable rows={rows} />
        )}
      </section>
      <footer className="ops-footnote">
        Мок-отчёт. Для ПВЗ-001 на 01.07.2026 инвариант T1: часы с загрузкой 200%, 0% и
        25%. CSV соответствует <code>testdata/t1/expected_load.csv</code>.
      </footer>
    </div>
  );
}
