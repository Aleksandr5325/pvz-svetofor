import { useEffect, useState } from 'react';
import type { CandidatePvz } from '../services/analysisService';
import { getCandidatePvz } from '../services/analysisService';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { ArrowUpRightIcon, ShieldCheckIcon } from '../components/icons';

export function AnalysisPage() {
  const [candidates, setCandidates] = useState<CandidatePvz[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void getCandidatePvz().then((c) => {
      if (alive) {
        setCandidates(c);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Кандидаты для проверки</h1>
          <p className="page-sub mb-0">Результат анализа загрузки сети</p>
        </div>
      </div>
      <div className="criteria-plate mb-4">
        Критерий: ПВЗ перегружен более чем в 15% рабочих часов или долго закрыт.
      </div>

      {loading && (
        <section className="panel-workspace" aria-label="Кандидаты">
          <Skeleton label="Анализируем…" rows={4} />
        </section>
      )}
      {!loading && candidates.length === 0 && (
        <section className="panel-workspace" aria-label="Кандидаты">
          <EmptyState icon={<ShieldCheckIcon size={28} />} title="Кандидатов нет">
            Все ПВЗ в норме.
          </EmptyState>
        </section>
      )}
      {!loading && candidates.length > 0 && (
        <section className="panel-workspace" aria-label="Кандидаты">
          <ul className="journal">
            {candidates.map((c) => (
              <li key={c.pvzId} className="journal-item status-danger">
                <span className="pvz-code">{c.pvzId}</span>
                <div className="journal-main">
                  <div className="journal-text">{c.reason}</div>
                </div>
                <div className="journal-action d-flex align-items-center gap-2">
                  <span className="load-badge status-danger">Требует проверки</span>
                  <a
                    className="btn btn-sm btn-outline-secondary"
                    href="#dashboard"
                    onClick={() => {
                      try {
                        sessionStorage.setItem('pvz:focus', c.pvzId);
                      } catch {
                        /* non-blocking */
                      }
                    }}
                  >
                    <ArrowUpRightIcon />
                    Открыть в дашборде
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <footer className="ops-footnote">
        Реальный источник — <code>GET /api/analysis/candidates</code> после подключения Go
        API.
      </footer>
    </div>
  );
}
