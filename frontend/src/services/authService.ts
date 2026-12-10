// Мок-сервис авторизации. Имитирует будущие Go-эндпоинты:
// POST /auth/login, POST /auth/logout, POST /auth/invite (регистрация по ссылке),
// GET /auth/me и сессию с TTL, после истечения которой нужно заново войти.
import type { Role, User } from '../types.ts';

export const SESSION_TTL_MS = 30 * 60 * 1000; // 30 минут

export const demoAccounts: Array<{
  email: string;
  password: string;
  name: string;
  role: Role;
  region: string | null;
  pvzIds: string[];
}> = [
  {
    email: 'admin@pvz.demo',
    password: 'admin123',
    name: 'Демо-администратор',
    role: 'admin',
    region: null,
    pvzIds: [],
  },
  {
    email: 'operator@pvz.demo',
    password: 'operator123',
    name: 'Анна Оператор',
    role: 'operator',
    region: 'ЦАО',
    pvzIds: ['PVZ-001', 'PVZ-002'],
  },
  {
    email: 'supervisor@pvz.demo',
    password: 'supervisor123',
    name: 'Борис Супервайзер',
    role: 'supervisor',
    region: 'ЦАО',
    pvzIds: [],
  },
  {
    email: 'analyst@pvz.demo',
    password: 'analyst123',
    name: 'Виктор Аналитик',
    role: 'analyst',
    region: null,
    pvzIds: [],
  },
];

export function resolveUser(email: string): User {
  const known = demoAccounts.find(
    (a) => a.email.toLowerCase() === email.trim().toLowerCase(),
  );
  if (known)
    return {
      id: `usr-${known.role}`,
      email: known.email,
      name: known.name,
      role: known.role,
      region: known.region,
      pvzIds: [...known.pvzIds],
    };
  // Производный аккаунт по домену/подстроке почты, чтобы ревьюер мог войти быстро.
  const local = email.trim().split('@')[0] || 'guest';
  const name = local.charAt(0).toUpperCase() + local.slice(1);
  const lower = email.trim().toLowerCase();
  if (lower.includes('operator'))
    return {
      id: 'usr-op',
      email,
      name,
      role: 'operator',
      region: 'ЦАО',
      pvzIds: ['PVZ-001', 'PVZ-002'],
    };
  if (lower.includes('supervisor') || lower.startsWith('sup'))
    return { id: 'usr-sup', email, name, role: 'supervisor', region: 'ЦАО', pvzIds: [] };
  return { id: 'usr-ana', email, name, role: 'analyst', region: null, pvzIds: [] };
}

// Сессия в памяти. Хранение в localStorage делает AuthContext; здесь только логика.
let sessionUser: User | null = null;
let sessionStart = 0;

export function isSessionExpired(): boolean {
  return sessionUser !== null && Date.now() - sessionStart > SESSION_TTL_MS;
}
export function me(): User | null {
  return !isSessionExpired() ? sessionUser : null;
}
export function restoreSession(user: User, start: number): void {
  sessionUser = user;
  sessionStart = start;
}
export function getSessionStart(): number {
  return sessionStart;
}
/** Имитация истечения сессии (для демонстрации и тестов). */
export function expireSessionNow(): void {
  sessionStart = 0;
}
export function logout(): void {
  sessionUser = null;
  sessionStart = 0;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// POST /auth/login
export async function login(email: string, password: string): Promise<User> {
  await delay(150);
  if (!email.trim()) throw new Error('Введите почту');
  if (!password) throw new Error('Введите пароль');
  if (password === 'bad') throw new Error('Неверные учётные данные');
  const user = resolveUser(email);
  if (user.role === 'admin' && !demoAccounts.some(a => a.role === 'admin' && a.password === password))
    throw new Error('Неверные учётные данные');
  sessionUser = user;
  sessionStart = Date.now();
  return user;
}

// POST /auth/invite — регистрация по пригласительной ссылке (token).
export async function finishInvite(
  token: string,
  name: string,
  email: string,
  role: Role,
): Promise<User> {
  await delay(150);
  if (!token.trim()) throw new Error('Недействительная ссылка приглашения');
  if (role === 'admin') throw new Error('Роль администратора нельзя выбрать при регистрации');
  if (!name.trim() || !email.trim()) throw new Error('Заполните имя и почту');
  const user: User = {
    id: `usr-${role}`,
    email: email.trim(),
    name: name.trim(),
    role,
    region: role === 'analyst' ? null : 'ЦАО',
    pvzIds: role === 'operator' ? ['PVZ-001', 'PVZ-002'] : [],
  };
  sessionUser = user;
  sessionStart = Date.now();
  return user;
}
