import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPvzByRole } from '../src/services/pvzService.ts';
import { resolveUser } from '../src/services/authService.ts';
import type { User } from '../src/types.ts';

function user(over: Partial<User>): User {
  return {
    id: 'u',
    email: 'u@pvz.demo',
    name: 'Пользователь',
    role: 'analyst',
    region: null,
    pvzIds: [],
    ...over,
  };
}

test('доступ: оператор видит только свои ПВЗ', () => {
  const operator = user({ role: 'operator', pvzIds: ['PVZ-001', 'PVZ-002'] });
  const ids = getPvzByRole(operator).map((p) => p.id);
  assert.deepEqual(ids, ['PVZ-001', 'PVZ-002']);
});

test('доступ: супервизор видит ПВЗ своего региона', () => {
  const supervisor = user({ role: 'supervisor', region: 'ЦАО' });
  const ids = getPvzByRole(supervisor).map((p) => p.id);
  assert.ok(ids.length > 0);
  for (const p of getPvzByRole(supervisor)) assert.equal(p.region, 'ЦАО');
});

test('доступ: аналитик видит все ПВЗ', () => {
  const analyst = user({ role: 'analyst' });
  assert.equal(getPvzByRole(analyst).length, 8);
});

test('доступ: resolveUser по домену выводит роль для производного адреса', () => {
  assert.equal(resolveUser('operator123@elsewhere.ru').role, 'operator');
  assert.equal(resolveUser('sup@elsewhere.ru').role, 'supervisor');
  assert.equal(resolveUser('ivan@elsewhere.ru').role, 'analyst');
});
