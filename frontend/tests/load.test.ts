import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLoad, getStatus, filterPvz } from '../src/lib/load.ts';
import { circleCoordinates } from '../src/lib/circle.ts';
import type { Pvz } from '../src/types.ts';
const base: Pvz = {
  id: 'PVZ-001',
  name: 'Тверская',
  address: 'Москва',
  region: 'ЦАО',
  coordinates: [37.6, 55.7],
  operations: 0,
  capacity: 100,
  isOpen: true,
};
test('границы цветов: 70 и 100 процентов остаются жёлтыми', () => {
  for (const [ops, status] of [
    [0, 'normal'],
    [69, 'normal'],
    [70, 'busy'],
    [90, 'busy'],
    [100, 'busy'],
    [101, 'overloaded'],
  ] as const)
    assert.equal(getStatus({ ...base, operations: ops }), status);
});
test('закрытый ПВЗ, отсутствие и ошибка данных не становятся нормальной нагрузкой', () => {
  assert.equal(getStatus({ ...base, isOpen: false, operations: 200 }), 'closed');
  for (const capacity of [0, -1, NaN, Infinity, null])
    assert.equal(getLoad({ ...base, capacity }), null);
  for (const operations of [-1, NaN, Infinity, null])
    assert.equal(getStatus({ ...base, operations }), 'unknown');
});
test('формула не ограничивает перегрузку ста процентами', () =>
  assert.equal(getLoad({ ...base, operations: 48, capacity: 40 }), 1.2));
test('поиск и фильтры применяются совместно, исходные данные сохранены', () => {
  const items = [base, { ...base, id: 'PVZ-002', region: 'САО', operations: 120 }];
  assert.deepEqual(filterPvz(items, ' ТВЕРСКАЯ ', 'ЦАО', 'normal'), [base]);
  assert.deepEqual(filterPvz(items, 'несуществующий', '', ''), []);
  assert.equal(items.length, 2);
});
test('круг замкнут и имеет радиус 1 км, 2 км меняет геометрию', () => {
  const center: [number, number] = [37.6, 55.7];
  const ring = circleCoordinates(center, 1000);
  assert.equal(ring.length, 65);
  assert.deepEqual(ring[0], ring.at(-1));
  const rad = Math.PI / 180;
  for (const p of ring) {
    const a =
      Math.sin(((p[1] - center[1]) * rad) / 2) ** 2 +
      Math.cos(center[1] * rad) *
        Math.cos(p[1] * rad) *
        Math.sin(((p[0] - center[0]) * rad) / 2) ** 2;
    assert.ok(Math.abs(2 * 6371008.8 * Math.asin(Math.sqrt(a)) - 1000) < 0.001);
  }
  assert.notDeepEqual(ring, circleCoordinates(center, 2000));
  assert.throws(() => circleCoordinates(center, 0));
});
