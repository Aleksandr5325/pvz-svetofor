// Мок-сервис операций. Имитирует будущий POST /api/operations.
// Проверки правил выполняются против хранилища mockDb; супервизор/аналитик
// могут вносить записи (права ограничены только у оператора его ПВЗ).
import {
  getCell,
  getOperations,
  incrementOperation,
  isDuplicate,
  isPvzClosed,
  registerIdentifier,
} from '../store/mockDb.ts';
import { me } from './authService.ts';
import type { OperationInput, SubmitResult } from '../types.ts';

function resolveDateHour(at: string): { date: string; hour: number } | null {
  const text = at.trim();
  if (!text) return null;
  const iso = /^(\d{4}-\d{2}-\d{2})T(\d{1,2})/.exec(text);
  if (iso) return { date: iso[1], hour: Number(iso[2]) };
  const dash = /^(\d{4}-\d{2}-\d{2})$/.exec(text);
  if (dash) return { date: dash[1], hour: 12 };
  return null;
}

// POST /api/operations
export async function submitOperation(input: OperationInput): Promise<SubmitResult> {
  const user = me();
  if (!user)
    return { ok: false, message: 'Сессия истекла, войдите снова', reason: 'forbidden' };
  const identifier = input.identifier.trim();
  if (!identifier)
    return {
      ok: false,
      message: 'Укажите идентификатор заказа/посылки',
      reason: 'invalid',
    };
  if (user.role === 'operator' && !user.pvzIds.includes(input.pvzId))
    return {
      ok: false,
      message: `Оператору недоступен ПВЗ ${input.pvzId}`,
      reason: 'forbidden',
    };
  if (isPvzClosed(input.pvzId))
    return { ok: false, message: 'ПВЗ закрыт', reason: 'closed' };
  if (isDuplicate(identifier))
    return { ok: false, message: 'Операция уже зарегистрирована', reason: 'duplicate' };
  const slot = resolveDateHour(input.at);
  if (!slot)
    return { ok: false, message: 'Некорректная дата операции', reason: 'invalid' };
  if (getCell(input.pvzId, slot.date, slot.hour).closed)
    return { ok: false, message: 'ПВЗ закрыт в этот час', reason: 'closed' };
  incrementOperation(input.pvzId, slot.date, slot.hour);
  registerIdentifier(identifier);
  return {
    ok: true,
    message: `Операция зарегистрирована: ${input.type} для ${identifier} на ПВЗ ${input.pvzId}.`,
  };
}

/** Текущая загрузка ПВЗ за час (для живого отклика после регистрации операции). */
export function currentHourLoad(
  pvzId: string,
  date: string,
  hour: number,
): number | null {
  const { load } = getCell(pvzId, date, hour);
  return load === null ? null : Math.round(load * 1000) / 10;
}
