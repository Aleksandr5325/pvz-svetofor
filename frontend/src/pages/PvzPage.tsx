import { useCallback, useMemo, useState } from 'react';
import type { PvzFiltersState } from '../types';
import type { View } from '../hooks/useRoute';
import { usePvz } from '../hooks/usePvz';
import { filterPvz, sortPvz } from '../lib/load';
import { PvzSummary } from '../components/PvzSummary';
import { PvzFilters } from '../components/PvzFilters';
import { PvzTable } from '../components/PvzTable';
import { PvzDetails } from '../components/PvzDetails';
import { PvzMap } from '../components/PvzMap';
import { LoadLegend } from '../components/LoadLegend';
import { EmptyState } from '../components/EmptyState';
import { RequestError } from '../components/RequestError';
import { Skeleton } from '../components/Skeleton';
import { RefreshIcon, SearchIcon } from '../components/icons';

const defaultFilters: PvzFiltersState = { query: '', region: '', status: '', sort: 'id' };

export function PvzPage({ view }: { view: View }) {
  const { items, loading, error, reload } = usePvz(10000);
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectPvz = useCallback((id: string) => setSelectedId(id), []);
  const regions = useMemo(
    () => [...new Set(items.map((item) => item.region))].sort(),
    [items],
  );
  const visible = useMemo(() => {
    const filtered = filterPvz(items, filters.query, filters.region, filters.status);
    return sortPvz(filtered, filters.sort);
  }, [items, filters]);
  const selected = visible.find((item) => item.id === selectedId);

  function renderContent() {
    if (loading && !items.length) return <Skeleton label="Загрузка списка…" rows={5} />;
    if (error) return <RequestError message={error} retry={reload} />;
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
          <p className="page-sub mb-0">Текущий час · данные сервера, автообновление</p>
        </div>
        <button className="btn btn-outline-secondary" disabled={loading} onClick={reload}>
          <RefreshIcon />
          Обновить
        </button>
      </div>
      <PvzSummary visible={visible} loading={loading && !items.length} />
      <div className={selected ? 'row g-3 align-items-start' : undefined}>
        <div className={selected ? 'col-12 col-lg-8' : undefined}>
          <section className="panel-workspace" aria-label="ПВЗ">
            <PvzFilters
              filters={filters}
              regions={regions}
              visibleCount={visible.length}
              totalCount={items.length}
              loading={loading && !items.length}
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
        Данные из <code>GET /api/v1/pvz</code> с учётом роли: оператор видит свои ПВЗ,
        супервайзер — свой регион, аналитик — всю сеть. Загрузка считается сервером за
        текущий час.
      </footer>
    </div>
  );
}
