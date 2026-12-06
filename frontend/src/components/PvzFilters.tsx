import { statusLabels } from '../lib/load';
import type { PvzFiltersState } from '../types';
import { ResetIcon } from './icons';
interface Props {
  filters: PvzFiltersState;
  regions: string[];
  visibleCount: number;
  totalCount: number;
  loading: boolean;
  onChange: (filters: PvzFiltersState) => void;
  onReset: () => void;
}
export function PvzFilters({
  filters,
  regions,
  visibleCount,
  totalCount,
  loading,
  onChange,
  onReset,
}: Props) {
  const { query, region, status, sort } = filters;
  return (
    <div className="filters">
      <div className="row g-3">
        <div className="col-12 col-md-4">
          <label className="form-label" htmlFor="search">
            Поиск ПВЗ
          </label>
          <input
            id="search"
            className="form-control"
            placeholder="Название, адрес или код"
            value={query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
          />
        </div>
        <div className="col-6 col-md-2">
          <label className="form-label" htmlFor="region">
            Регион
          </label>
          <select
            id="region"
            className="form-select"
            value={region}
            onChange={(e) => onChange({ ...filters, region: e.target.value })}
          >
            <option value="">Все регионы</option>
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="col-6 col-md-3">
          <label className="form-label" htmlFor="status">
            Состояние
          </label>
          <select
            id="status"
            className="form-select"
            value={status}
            onChange={(e) =>
              onChange({
                ...filters,
                status: e.target.value as PvzFiltersState['status'],
              })
            }
          >
            <option value="">Все состояния</option>
            {Object.entries(statusLabels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-12 col-md-3">
          <label className="form-label" htmlFor="sort">
            Порядок
          </label>
          <select
            id="sort"
            className="form-select"
            value={sort}
            onChange={(e) =>
              onChange({ ...filters, sort: e.target.value as PvzFiltersState['sort'] })
            }
          >
            <option value="id">По коду ПВЗ</option>
            <option value="load">Сначала перегруженные</option>
          </select>
        </div>
      </div>
      <div className="filters-foot">
        <span className="small text-secondary" role="status">
          {loading ? 'Получаем данные…' : `Найдено ${visibleCount} из ${totalCount}`}
        </span>
        <button className="btn btn-sm btn-outline-secondary" onClick={onReset}>
          <ResetIcon />
          Сбросить фильтры
        </button>
      </div>
    </div>
  );
}
