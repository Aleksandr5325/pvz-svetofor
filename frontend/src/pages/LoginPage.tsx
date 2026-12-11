import { useState, type FormEvent } from 'react';
import type { Route } from '../hooks/useRoute';
import { useAuth } from '../context/AuthContext';
import { request } from '../adminApi';
import { navigate } from '../hooks/useRoute';
export function LoginPage({ route, expired }: { route: Route; expired?: boolean }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const [name, setName] = useState('');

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
      await request('/auth/invite/complete', 'POST', { token, full_name: name, password });
      setPassword('');
      navigate('#login');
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
              <label className="form-label" htmlFor="invite-password">Пароль</label>
              <input id="invite-password" className="form-control" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required />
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

      </section>
    </div>
  );
}
