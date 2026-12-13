import type { Route } from '../hooks/useRoute';
import type { User } from '../types';
import { LogoutIcon } from './icons';

interface NavItem {
  route: string;
  label: string;
  key: Route['name'];
}

function roleNav(user: User): NavItem[] {
  const items: NavItem[] = [
    { route: '#list', label: 'Список ПВЗ', key: 'list' },
    { route: '#map', label: 'Карта ПВЗ', key: 'map' },
    { route: '#dashboard', label: 'Дашборд', key: 'dashboard' },
    { route: '#report', label: 'Отчёт', key: 'report' },
  ];
  if (user.role === 'operator') {
    items.push({ route: '#operator', label: 'Ввод операции', key: 'operator' });
  }
  if (user.role === 'supervisor') {
    items.push({ route: '#notifications', label: 'Уведомления', key: 'notifications' });
  }
  if (user.role === 'analyst') {
    items.push({ route: '#analysis', label: 'Аналитика', key: 'analysis' });
  }
  // API отчёта не доступен администратору — пункт меню скрываем.
  return user.role === 'admin' ? items.filter((item) => item.key !== 'report') : items;
}

const roleLabels: Record<User['role'], string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  supervisor: 'Супервайзер',
  analyst: 'Аналитик',
};

export function AppHeader({
  user,
  route,
  onLogout,
}: {
  user: User | null;
  route: Route;
  onLogout?: () => void;
}) {
  const items: NavItem[] = user ? roleNav(user) : [];
  if (!user) items.push({ route: '#login', label: 'Вход', key: 'login' });
  if (user?.role === 'admin')
    items.push({ route: '#admin', label: 'Панель администратора', key: 'admin' });
  const activeKey =
    user?.role === 'operator' && route.name === 'operator' ? 'operator' : route.name;
  return (
    <header className="app-header">
      <div className="container-xl app-header__inner">
        <a
          href="#list"
          className="brand"
          onClick={user ? undefined : (e) => e.preventDefault()}
        >
          <span className="traffic-icon" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          ПВЗ-Светофор
        </a>
        <nav className="app-nav" aria-label="Основная навигация">
          {items.map((item) => (
            <a
              key={item.key}
              href={item.route}
              className={`nav-item ${activeKey === item.key ? 'active' : ''}`}
              aria-current={activeKey === item.key ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
          {user && user.role !== 'admin' && (
            <span className="nav-item text-secondary" aria-disabled="true">
              Панель администратора
            </span>
          )}
        </nav>
        {user && (
          <div className="app-header__user">
            <span>
              <span className="role-name">{user.name} · </span>
              <span className="role-chip">{roleLabels[user.role]}</span>
            </span>
            <button className="btn btn-sm btn-outline-secondary" onClick={onLogout}>
              <LogoutIcon />
              Выйти
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
