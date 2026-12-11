import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { currentUser, remember } from '../services/serverSession';
import { changeSession } from '../adminApi';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  sessionExpired: boolean;
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
}
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState('');
  function update(value: User | null) { remember(value); setUser(value); }
  useEffect(() => {
    let active = true;
    currentUser().then(value => { if (active) update(value); })
      .catch(() => { if (active) update(null); })
      .finally(() => { if (active) setReady(true); });
    function expire() { update(null); setExpired(true); }
    window.addEventListener('session-expired', expire);
    return () => { active = false; window.removeEventListener('session-expired', expire); };
  }, []);
  async function login(email: string, password: string) {
    await changeSession('/auth/login', {email, password});
    const value = await currentUser();
    update(value); setExpired(false); setError('');
    return value;
  }
  async function logout() {
    try { await changeSession('/auth/logout'); update(null); setError(''); }
    catch { setError('Не удалось выйти. Попробуйте ещё раз.'); }
  }
  return <AuthContext.Provider value={{user, sessionExpired: expired, login, logout}}>
    {error && <p role="alert">{error}</p>}
    {ready ? children : <p>Проверяем вход…</p>}
  </AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Требуется AuthProvider');
  return value;
}
