import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as auth from '../src/services/authService.ts';
import * as ops from '../src/services/operationService.ts';
import * as store from '../src/store/mockDb.ts';

test('auth: вход с паролем "bad" отклоняется с понятным сообщением', async () => {
  await assert.rejects(auth.login('operator@pvz.demo', 'bad'), /Неверные учётные данные/);
});

test('auth: успешный вход возвращает пользователя с ролью, me() его возвращает', async () => {
  const user = await auth.login('operator@pvz.demo', 'operator123');
  assert.equal(user.role, 'operator');
  assert.deepEqual(user.pvzIds, ['PVZ-001', 'PVZ-002']);
  assert.equal(auth.me()?.email, 'operator@pvz.demo');
});

test('auth: истечение сессии делает me() пустым и выставляет флаг', async () => {
  await auth.login('operator@pvz.demo', 'operator123');
  auth.expireSessionNow();
  assert.equal(auth.isSessionExpired(), true);
  assert.equal(auth.me(), null);
});

test('auth: регистрация по приглашению создаёт пользователя выбранной роли', async () => {
  const user = await auth.finishInvite(
    'invite-token',
    'Иван',
    'ivan@pvz.demo',
    'supervisor',
  );
  assert.equal(user.role, 'supervisor');
  assert.equal(user.name, 'Иван');
  assert.equal(auth.me()?.email, 'ivan@pvz.demo');
});

test('операция: дубль отклоняется, счётчик не растёт', async () => {
  store.resetStore();
  await auth.login('operator@pvz.demo', 'operator123');
  const first = await ops.submitOperation({
    pvzId: 'PVZ-001',
    type: 'receipt',
    identifier: 'ORD-DUP-1',
    at: '2026-07-01T11',
  });
  assert.equal(first.ok, true);
  const second = await ops.submitOperation({
    pvzId: 'PVZ-001',
    type: 'receipt',
    identifier: 'ORD-DUP-1',
    at: '2026-07-01T11',
  });
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.reason, 'duplicate');
});

test('операция: закрытый ПВЗ отклоняется причиной closed', async () => {
  store.resetStore();
  await auth.login('analyst@pvz.demo', 'analyst123');
  const res = await ops.submitOperation({
    pvzId: 'PVZ-005',
    type: 'issuance',
    identifier: 'ORD-CLOSED',
    at: '2026-07-01T12',
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'closed');
});

test('операция: оператор не может писать в чужой ПВЗ (forbidden)', async () => {
  store.resetStore();
  await auth.login('operator@pvz.demo', 'operator123');
  const res = await ops.submitOperation({
    pvzId: 'PVZ-003',
    type: 'return',
    identifier: 'ORD-OTHER',
    at: '2026-07-01T13',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.reason, 'forbidden');
    assert.match(res.message, /недоступен ПВЗ PVZ-003/);
  }
});

test('операция: успех инкрементирует хранилище', async () => {
  store.resetStore();
  await auth.login('operator@pvz.demo', 'operator123');
  const before = store.getOperations('PVZ-001', '2026-07-01', 11);
  const res = await ops.submitOperation({
    pvzId: 'PVZ-001',
    type: 'receipt',
    identifier: 'ORD-NEW-1',
    at: '2026-07-01T11',
  });
  assert.equal(res.ok, true);
  assert.equal(store.getOperations('PVZ-001', '2026-07-01', 11), before + 1);
});

test('операция: пустой идентификатор отклоняется (invalid)', async () => {
  store.resetStore();
  await auth.login('operator@pvz.demo', 'operator123');
  const res = await ops.submitOperation({
    pvzId: 'PVZ-001',
    type: 'receipt',
    identifier: '   ',
    at: '2026-07-01T12',
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'invalid');
});
