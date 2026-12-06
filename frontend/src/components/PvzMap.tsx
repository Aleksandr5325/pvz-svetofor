import { useState } from 'react';
import type { Pvz } from '../types';
import { MapView } from './MapView';
export function PvzMap({
  items,
  onSelect,
}: {
  items: Pvz[];
  onSelect: (id: string) => void;
}) {
  const [radius, setRadius] = useState(1);
  const [showZones, setShowZones] = useState(true);
  return (
    <>
      <div className="panel-toolbar">
        <div className="form-check mb-0">
          <input
            id="zones"
            className="form-check-input"
            type="checkbox"
            checked={showZones}
            onChange={(e) => setShowZones(e.target.checked)}
          />
          <label htmlFor="zones" className="form-check-label">
            Зоны обслуживания
          </label>
        </div>
        <label htmlFor="radius">Радиус</label>
        <select
          id="radius"
          className="form-select control-narrow"
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
        >
          <option value={0.5}>0,5 км</option>
          <option value={1}>1 км</option>
          <option value={2}>2 км</option>
          <option value={3}>3 км</option>
        </select>
        <span className="small text-secondary">
          Условные круги, без учёта дорог и спроса
        </span>
      </div>
      <MapView items={items} radius={radius} showZones={showZones} onSelect={onSelect} />
    </>
  );
}
