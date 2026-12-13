import type { Dispatch, SetStateAction } from 'react';
import type { Pvz } from '../types';
import { operationLabels, type LoadFilters } from '../services/monitorApi';
import { PeriodFields } from './PeriodFields';

export function LoadFilterFields({
  filters,
  regions,
  available,
  dashboard,
  change,
}: {
  filters: LoadFilters;
  regions: Map<string, string>;
  available: Pvz[];
  dashboard: boolean;
  change: Dispatch<SetStateAction<LoadFilters>>;
}) {
  return (
    <div className="filters d-flex flex-wrap gap-3">
      <PeriodFields
        from={filters.from}
        to={filters.to}
        change={(part, value) => change((old) => ({ ...old, [part]: value }))}
      />
      <label>
        Регион
        <select
          className="form-select"
          value={filters.region_id}
          onChange={(e) => change({ ...filters, region_id: e.target.value, pvz_id: '' })}
        >
          <option value="">Все доступные регионы</option>
          {[...regions].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        ПВЗ
        <select
          className="form-select"
          value={filters.pvz_id}
          onChange={(e) => change({ ...filters, pvz_id: e.target.value })}
        >
          {!dashboard && <option value="">Все доступные ПВЗ</option>}
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id} · {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Тип операции
        <select
          className="form-select"
          value={filters.type}
          onChange={(e) =>
            change({ ...filters, type: e.target.value as LoadFilters['type'] })
          }
        >
          <option value="">Все типы</option>
          {Object.entries(operationLabels).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
