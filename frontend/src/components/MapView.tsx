import { loadMapApi } from '../services/yandexMaps';
import { useEffect, useRef, useState } from 'react';
import type * as YMaps from '@yandex/ymaps3-types';
import type { Pvz } from '../types';
import { circleCoordinates } from '../lib/circle';
import { formatLoad, getStatus, statusColors } from '../lib/load';

type MapChild = YMaps.YMapFeature | YMaps.YMapMarker;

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
  const mapRef = useRef<YMaps.YMap | null>(null);
  const apiRef = useRef<typeof YMaps | null>(null);
  const childrenRef = useRef<MapChild[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = import.meta.env.VITE_YANDEX_MAPS_API_KEY?.trim();

  // Карта создаётся один раз: масштаб и положение переживают обновления данных.
  useEffect(() => {
    if (!key || !container.current) return;
    let disposed = false;
    setError('');
    setReady(false);
    loadMapApi(key)
      .then(async (api) => {
        if (disposed || !container.current) return;
        let zoomControl: InstanceType<typeof api.YMapControls> | undefined;
        try {
          const { YMapZoomControl } = (await api.import.default(
            '@yandex/ymaps3-controls@0.0.1',
          )) as typeof import('@yandex/ymaps3-types/packages/controls');
          if (disposed || !container.current) return;
          zoomControl = new api.YMapControls({ position: 'right' }, [new YMapZoomControl({})]);
        } catch {
          zoomControl = undefined;
        }
        if (disposed || !container.current) return;
        apiRef.current = api;
        const scheme = new api.YMapDefaultSchemeLayer({});
        const features = new api.YMapDefaultFeaturesLayer({});
        mapRef.current = new api.YMap(
          container.current,
          { location: { center: [37.61, 55.745], zoom: 10 } },
          zoomControl ? [scheme, features, zoomControl] : [scheme, features],
        );
        setReady(true);
      })
      .catch((reason) => {
        if (!disposed)
          setError(reason instanceof Error ? reason.message : 'Ошибка карты');
      });
    return () => {
      disposed = true;
      childrenRef.current = [];
      mapRef.current?.destroy();
      mapRef.current = null;
      apiRef.current = null;
    };
  }, [key, attempt]);

  // Данные обновляются на существующей карте: заменяются только маркеры и зоны.
  useEffect(() => {
    const map = mapRef.current;
    const api = apiRef.current;
    if (!ready || !map || !api) return;
    childrenRef.current.forEach((child) => map.removeChild(child));
    childrenRef.current = [];
    items.forEach((p) => {
      if (!p.coordinates) return;
      const color = statusColors[getStatus(p)];
      if (showZones && radius > 0) {
        const zone = new api.YMapFeature({
          geometry: {
            type: 'Polygon',
            coordinates: [circleCoordinates(p.coordinates, radius * 1000)],
          },
          style: { fill: color, fillOpacity: 0.3, stroke: [{ color, width: 2 }] },
        });
        map.addChild(zone);
        childrenRef.current.push(zone);
      }
      const marker = document.createElement('button');
      marker.className = 'map-marker';
      marker.style.backgroundColor = color;
      marker.textContent = p.id.slice(-3);
      marker.title = `${p.name}: ${formatLoad(p)}`;
      marker.setAttribute(
        'aria-label',
        `${p.name}, загрузка ${formatLoad(p)}. Открыть карточку`,
      );
      marker.onclick = () => onSelectRef.current(p.id);
      const point = new api.YMapMarker({ coordinates: p.coordinates }, marker);
      map.addChild(point);
      childrenRef.current.push(point);
    });
  }, [items, radius, showZones, ready]);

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
