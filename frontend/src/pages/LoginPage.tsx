import { useState, type FormEvent } from 'react';
import type { Route } from '../hooks/useRoute';
import { useAuth } from '../context/AuthContext';
import { demoAccounts } from '../services/authService';
import { navigate } from '../hooks/useRoute';
import type { Role } from '../types';

const roleLabels: Record<Role, string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  supervisor: 'Супервайзер',
  analyst: 'Аналитик',
};

export function LoginPage({ route, expired }: { route: Route; expired?: boolean }) {
  const { login, finishInvite } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const [name, setName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('operator');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const user = await login(email, password);
      if (route.name === 'admin') return;
      if (user.role === 'admin') {
        navigate('#admin');
        return;
      }
      navigate(user.role === 'operator' ? '#operator' : '#dashboard');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось войти');
    } finally {
      setPending(false);
    }
  }

  async function onRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    setPending(true);
    const token = route.name === 'register' ? route.token : '';
    try {
      const user = await finishInvite(token, name, inviteEmail, inviteRole);
      navigate(user.role === 'operator' ? '#operator' : '#dashboard');
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Не удалось завершить регистрацию',
      );
    } finally {
      setPending(false);
    }
  }

  const isRegister = route.name === 'register';

  return (
    <div className="login-page">
      <section className="panel-inspector login-card" aria-label="Вход">
        <h1>Вход в систему {isRegister ? 'по приглашению' : ''}</h1>
        {route.name === 'admin' && <p>Для доступа к справочникам войдите как администратор.</p>}
        {expired && (
          <div className="alert alert-ops-warning mb-3" role="alert">
            Сессия истекла. Войдите снова.
          </div>
        )}
        {error && (
          <div className="alert alert-danger mb-3" role="alert">
            {error}
          </div>
        )}

        {isRegister ? (
          <form onSubmit={onRegister} noValidate>
            <div className="mb-3">
              <label className="form-label" htmlFor="invite-name">
                Имя
              </label>
              <input
                id="invite-name"
                className="form-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="invite-email">
                Почта
              </label>
              <input
                id="invite-email"
                type="email"
                className="form-control"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="invite-role">
                Роль
              </label>
              <select
                id="invite-role"
                className="form-select"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
              >
                {(Object.keys(roleLabels) as Role[]).filter(r => r !== 'admin').map((r) => (
                  <option key={r} value={r}>
                    {roleLabels[r]}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary w-100" disabled={pending}>
              {pending && <span className="spinner" aria-hidden="true" />}
              Завершить регистрацию
            </button>
            <p className="small text-secondary mt-3 mb-0">
              Токен: <code>{route.name === 'register' ? route.token : '—'}</code>
              <br />
              <a href="#login" className="text-decoration-none">
                Уже есть аккаунт? Войти
              </a>
            </p>
          </form>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <div className="mb-3">
              <label className="form-label" htmlFor="email">
                Почта
              </label>
              <input
                id="email"
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="password">
                Пароль
              </label>
              <input
                id="password"
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <button
              className="btn btn-primary w-100"
              disabled={!email || !password || pending}
            >
              {pending && <span className="spinner" aria-hidden="true" />}
              Войти
            </button>
          </form>
        )}

        <div className="service-block">
          <p className="service-title">Демо-аккаунты для ревьюера</p>
          <ul className="service-list">
            {demoAccounts.map((a) => (
              <li key={a.email}>
                <span className="service-acc">
                  <strong>{a.name}</strong>
                  <span className="role-chip">{roleLabels[a.role]}</span>
                  <span className="small text-secondary">{a.email}</span>
                </span>
                <button
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(a.password);
                  }}
                >
                  Подставить
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="ops-footnote login-footnote">
        Демо-режим. Серверная авторизация ещё не подключена; вход выполняется на
        мок-сервисе.
      </footer>
    </div>
  );
}
