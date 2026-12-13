import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { currentUser } from '../services/serverSession';
import { ApiError } from '../services/api';
import { RequestError } from '../components/RequestError';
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
  const [attempt, setAttempt] = useState(0);
  const [checkError, setCheckError] = useState('');
  useEffect(() => {
    let active = true;
    currentUser()
      .then((value) => {
        if (active) setUser(value);
      })
      .catch((reason) => {
        if (active && !(reason instanceof ApiError && reason.status === 401)) {
          setCheckError(
            reason instanceof Error ? reason.message : 'Не удалось проверить вход.',
          );
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });
    function expire() {
      setUser(null);
      setExpired(true);
    }
    window.addEventListener('session-expired', expire);
    return () => {
      active = false;
      window.removeEventListener('session-expired', expire);
    };
  }, [attempt]);
  async function login(email: string, password: string) {
    await changeSession('/auth/login', { email, password });
    const value = await currentUser();
    setUser(value);
    setExpired(false);
    setError('');
    return value;
  }
  async function logout() {
    try {
      await changeSession('/auth/logout');
      setUser(null);
      setError('');
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз.');
    }
  }
  return (
    <AuthContext.Provider value={{ user, sessionExpired: expired, login, logout }}>
      {error && <p role="alert">{error}</p>}
      {checkError ? (
        <RequestError
          message={checkError}
          retry={() => {
            setCheckError('');
            setReady(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : ready ? (
        children
      ) : (
        <p>Проверяем вход…</p>
      )}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Требуется AuthProvider');
  return value;
}
