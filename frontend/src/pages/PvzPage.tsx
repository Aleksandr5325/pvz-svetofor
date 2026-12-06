import { useCallback, useMemo, useState } from 'react';
import type { Pvz, PvzFiltersState } from '../types';
import type { View } from '../hooks/useRoute';
import { usePvz } from '../hooks/usePvz';
import { demoPeriod } from '../data/pvz';
import { filterPvz, sortPvz } from '../lib/load';
import { PvzSummary } from '../components/PvzSummary';
import { PvzFilters } from '../components/PvzFilters';
import { PvzTable } from '../components/PvzTable';
import { PvzDetails } from '../components/PvzDetails';
import { PvzMap } from '../components/PvzMap';
import { LoadLegend } from '../components/LoadLegend';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { RefreshIcon, SearchIcon } from '../components/icons';

const defaultFilters: PvzFiltersState = { query: '', region: '', status: '', sort: 'id' };

export function PvzPage({ view, itemsOverride }: { view: View; itemsOverride?: Pvz[] }) {
  const { items, loading, error, reload } = usePvz();
  const scoped = itemsOverride !== undefined ? itemsOverride : items;
  const showLoading = itemsOverride !== undefined ? false : loading;
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectPvz = useCallback((id: string) => setSelectedId(id), []);
  const regions = useMemo(
    () => [...new Set(scoped.map((item) => item.region))].sort(),
    [scoped],
  );
  const visible = useMemo(() => {
    const filtered = filterPvz(scoped, filters.query, filters.region, filters.status);
    return sortPvz(filtered, filters.sort);
  }, [scoped, filters]);
  const selected = visible.find((item) => item.id === selectedId);

  function renderContent() {
    if (showLoading) return <Skeleton label="Загрузка списка…" rows={5} />;
    if (error)
      return (
        <div className="workspace-body" role="alert">
          <div className="alert alert-danger mb-3">{error}</div>
          <button className="btn btn-outline-secondary" onClick={reload}>
            Повторить
          </button>
        </div>
      );
    if (visible.length === 0)
      return (
        <EmptyState
          icon={<SearchIcon size={28} />}
          title="ПВЗ не найдены"
          action={
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setFilters(defaultFilters)}
            >
              Сбросить фильтры
            </button>
          }
        >
          Измените запрос или сбросьте фильтры.
        </EmptyState>
      );
    if (view === 'map') return <PvzMap items={visible} onSelect={selectPvz} />;
    return (
      <PvzTable items={visible} selectedId={selected?.id ?? null} onSelect={selectPvz} />
    );
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{view === 'list' ? 'Загрузка пунктов выдачи' : 'Карта пунктов выдачи'}</h1>
          <p className="page-sub mb-0">{demoPeriod}</p>
        </div>
        <button
          className="btn btn-outline-secondary"
          disabled={showLoading}
          onClick={reload}
        >
          <RefreshIcon />
          Обновить примеры
        </button>
      </div>
      <PvzSummary visible={visible} loading={showLoading} />
      <div className={selected ? 'row g-3 align-items-start' : undefined}>
        <div className={selected ? 'col-12 col-lg-8' : undefined}>
          <section className="panel-workspace" aria-label="ПВЗ">
            <PvzFilters
              filters={filters}
              regions={regions}
              visibleCount={visible.length}
              totalCount={scoped.length}
              loading={showLoading}
              onChange={setFilters}
              onReset={() => setFilters(defaultFilters)}
            />
            {renderContent()}
            <LoadLegend />
          </section>
        </div>
        {selected && (
          <div className="col-12 col-lg-4 inspector-sticky">
            <PvzDetails
              key={selected.id}
              pvz={selected}
              onClose={() => setSelectedId(null)}
            />
          </div>
        )}
      </div>
      <footer className="ops-footnote">
        Демонстрационные данные. Подключение к серверу ещё не выполнено; показатели не
        обновляются в реальном времени. Загрузка = операции за час / пропускная
        способность. Операции: приём, выдача, возврат.
      </footer>
    </div>
  );
}
