import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDirectories, saveDirectories, nextPointCode } from '../src/directories.ts';

test('справочники админки сохраняются и перечитываются из localStorage', () => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  try {
    const data = loadDirectories();
    const id = nextPointCode(data.points);
    data.regions.push({ id: 'TEST', name: 'Тест', timezone: 'Europe/Moscow' });
    data.points.push({
      id,
      name: 'Новый',
      address: 'ул. Мира',
      region_id: 'TEST',
      is_active: true,
    });
    data.schedules[id] = [
      { day_of_week: 3, open_time: '08:00', close_time: '10:00', is_day_off: false },
    ];
    data.capacity.push({
      id: 'c1',
      pvz_id: id,
      effective_from: '2026-07-01T09:00:00+03:00',
      ops_per_hour: 15,
    });
    saveDirectories(data);
    const restored = loadDirectories();
    assert.ok(restored.points.some((point) => point.id === id));
    assert.deepEqual(restored.schedules[id], data.schedules[id]);
    assert.deepEqual(
      restored.capacity.find((row) => row.id === 'c1'),
      data.capacity[0],
    );
    assert.notEqual(nextPointCode(restored.points), id);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
