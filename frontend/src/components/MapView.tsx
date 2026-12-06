import { loadMapApi } from '../services/yandexMaps';
import { useEffect, useRef, useState } from 'react';
import type * as YMaps from '@yandex/ymaps3-types';
import type { Pvz } from '../types';
import { circleCoordinates } from '../lib/circle';
import { formatLoad, getStatus, statusColors } from '../lib/load';
export function MapView({
  items,
  radius,
  showZones,
  onSelect,
}: {
  items: Pvz[];
  radius: number;
  showZones: boolean;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = import.meta.env.VITE_YANDEX_MAPS_API_KEY?.trim();
  useEffect(() => {
    if (!key || !container.current) return;
    let disposed = false;
    let map: YMaps.YMap | undefined;
    setError('');
    setReady(false);
    loadMapApi(key)
      .then((api) => {
        if (disposed || !container.current) return;
        map = new api.YMap(
          container.current,
          { location: { center: [37.61, 55.745], zoom: 10 } },
          [new api.YMapDefaultSchemeLayer({}), new api.YMapDefaultFeaturesLayer({})],
        );
        items.forEach((p) => {
          if (!p.coordinates) return;
          const color = statusColors[getStatus(p)];
          if (showZones)
            map!.addChild(
              new api.YMapFeature({
                geometry: {
                  type: 'Polygon',
                  coordinates: [circleCoordinates(p.coordinates, radius * 1000)],
                },
                style: { fill: color, fillOpacity: 0.3, stroke: [{ color, width: 2 }] },
              }),
            );
          const marker = document.createElement('button');
          marker.className = 'map-marker';
          marker.style.backgroundColor = color;
          marker.textContent = p.id.slice(-3);
          marker.title = `${p.name}: ${formatLoad(p)}`;
          marker.setAttribute(
            'aria-label',
            `${p.name}, загрузка ${formatLoad(p)}. Открыть карточку`,
          );
          marker.onclick = () => onSelect(p.id);
          map!.addChild(new api.YMapMarker({ coordinates: p.coordinates }, marker));
        });
        setReady(true);
      })
      .catch((reason) => {
        if (!disposed)
          setError(reason instanceof Error ? reason.message : 'Ошибка карты');
      });
    return () => {
      disposed = true;
      map?.destroy();
    };
  }, [items, radius, showZones, onSelect, key, attempt]);
  if (!key)
    return (
      <div className="map-placeholder">
        <h2 className="h5">Карта готова к подключению</h2>
        <p>Для настоящей карты нужен ключ JavaScript API Яндекс Карт.</p>
        <p className="small text-secondary mb-0">
          Укажите VITE_YANDEX_MAPS_API_KEY в frontend/.env.local и разрешите localhost в
          настройках ключа. Затем перезапустите приложение. Список ПВЗ работает без ключа.
        </p>
      </div>
    );
  return (
    <div className="position-relative">
      <div ref={container} className="map-container" aria-label="Карта ПВЗ" />
      {!ready && (
        <div className="map-overlay" role="status">
          {error ? (
            <div>
              <p>{error}</p>
              <button
                className="btn btn-outline-secondary"
                onClick={() => setAttempt((a) => a + 1)}
              >
                Повторить
              </button>
            </div>
          ) : (
            'Загружаем карту…'
          )}
        </div>
      )}
    </div>
  );
}
