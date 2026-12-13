import { useState } from 'react';
import type { Pvz } from '../types';
import { useApiQuery } from '../hooks/useApiQuery';
import { fetchSettings } from '../services/monitorApi';
import { MapView } from './MapView';
import { RequestError } from './RequestError';

export function PvzMap({
  items,
  onSelect,
}: {
  items: Pvz[];
  onSelect: (id: string) => void;
}) {
  const [showZones, setShowZones] = useState(true);
  const {
    data: settings,
    loading,
    error,
    reload,
  } = useApiQuery('network-settings', fetchSettings, 10000);
  const radiusMeters = settings?.radius_meters ?? 0;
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
        <span className="small text-secondary" role="status">
          {loading && !settings
            ? 'Загружаем радиус из настроек сети…'
            : `Радиус зоны: ${radiusMeters.toLocaleString('ru-RU')} м (из настроек сети). Условные круги, без учёта дорог и спроса.`}
        </span>
      </div>
      {error && <RequestError message={error} retry={reload} />}
      <MapView
        items={items}
        radius={radiusMeters / 1000}
        showZones={showZones && radiusMeters > 0}
        onSelect={onSelect}
      />
    </>
  );
}
