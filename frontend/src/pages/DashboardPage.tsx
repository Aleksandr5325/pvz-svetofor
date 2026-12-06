import { useEffect, useMemo, useState } from 'react';
import type { DashboardData, User } from '../types';
import { getPvzByRole } from '../services/pvzService';
import { getDashboard } from '../services/dashboardService';
import { HeatMatrix } from '../components/HeatMatrix';
import { KpiCards } from '../components/KpiCards';
import { Skeleton } from '../components/Skeleton';

export function DashboardPage({ user }: { user: User }) {
  const pvzs = useMemo(() => getPvzByRole(user), [user]);
  const focusPvz = useMemo(() => {
    try {
      return sessionStorage.getItem('pvz:focus') ?? '';
    } catch {
      return '';
    }
  }, []);
  const [pvzId, setPvzId] = useState(
    focusPvz && pvzs.some((p) => p.id === focusPvz) ? focusPvz : (pvzs[0]?.id ?? ''),
  );
  const [from, setFrom] = useState('2026-07-01');
  const [to, setTo] = useState('2026-07-01');
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    try {
      sessionStorage.removeItem('pvz:focus');
    } catch {
      /* non-blocking */
    }
  }, []);

  useEffect(() => {
    if (!pvzId) return;
    let alive = true;
    void getDashboard(pvzId, from, to).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [pvzId, from, to]);

  const peakHours = useMemo(() => {
    if (!data) return new Set<string>();
    const open = data.cells
      .filter((c) => c.hasData && !c.closed && c.load !== null)
      .sort((a, b) =>
        a.date !== b.date ? a.date.localeCompare(b.date) : a.hour - b.hour,
      );
    let best: { key: string; mean: number } | null = null;
    for (let i = 0; i + 1 < open.length; i++) {
      const a = open[i];
      const b = open[i + 1];
      if (a.date !== b.date || b.hour !== a.hour + 1) continue;
      const mean = ((a.load as number) + (b.load as number)) / 2;
      if (!best || mean > best.mean)
        best = { key: `${a.date}:${a.hour}:${b.hour}`, mean };
    }
    return new Set(best ? [best.key] : []);
  }, [data]);

  const selectedName = pvzs.find((p) => p.id === pvzId)?.name ?? '';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Дашборд ПВЗ</h1>
          <p className="page-sub mb-0">
            {selectedName && `${selectedName} · `}дни × часы
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <select
            className="form-select control-pvz"
            aria-label="ПВЗ"
            value={pvzId}
            onChange={(e) => setPvzId(e.target.value)}
          >
            {pvzs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} · {p.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="form-control"
            aria-label="С даты"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            type="date"
            className="form-control"
            aria-label="По дату"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </div>
      <KpiCards k1={data?.k1 ?? null} k2={data?.k2 ?? null} />
      <section className="panel-workspace" aria-label="Тепловая матрица">
        {data ? (
          <div className="heat-wrap">
            <HeatMatrix cells={data.cells} peakHours={peakHours} />
          </div>
        ) : (
          <Skeleton label="Загружаем дашборд…" rows={6} />
        )}
        <div className="load-legend">
          <span>
            <i className="legend-dot green" /> &lt; 70%
          </span>
          <span>
            <i className="legend-dot yellow" /> 70–100%
          </span>
          <span>
            <i className="legend-dot red" /> &gt; 100%
          </span>
          <span>
            <span className="heat-chip heat-zero" aria-hidden="true" /> 0%
          </span>
          <span>
            <span className="heat-chip heat-closed" aria-hidden="true" /> закрыто
          </span>
          <span>
            <span className="heat-chip heat-missing" aria-hidden="true" /> нет данных
          </span>
          <span>
            <span className="heat-chip heat-peak" aria-hidden="true" /> окно пика (K1)
          </span>
        </div>
      </section>
      <footer className="ops-footnote">
        Демонстрационные данные из мок-хранилища. Реальные данные придут из{' '}
        <code>GET /api/dashboard</code> после подключения Go API.
      </footer>
    </div>
  );
}
