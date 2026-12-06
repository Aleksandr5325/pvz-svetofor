import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import * as authService from '../services/authService.ts';
import type { Role, User } from '../types.ts';

interface AuthContextValue {
  user: User | null;
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  finishInvite: (token: string, name: string, email: string, role: Role) => Promise<User>;
}

const STORAGE_KEY = 'pvz-svetofor.user';
const START_KEY = 'pvz-svetofor.sessionStart';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as User;
      return parsed && parsed.email ? parsed : null;
    } catch {
      return null;
    }
  });
  const [sessionExpired, setSessionExpired] = useState(false);

  // Восстановление сессии из localStorage и запуск контроля истечения TTL.
  useEffect(() => {
    const start = Number(localStorage.getItem(START_KEY) || Date.now());
    if (user) authService.restoreSession(user, start);
    const timer = window.setInterval(() => {
      if (authService.isSessionExpired()) {
        setSessionExpired(true);
        setUser(null);
        authService.logout();
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(START_KEY);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const next = await authService.login(email, password);
    setSessionExpired(false);
    setUser(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    localStorage.setItem(START_KEY, String(authService.getSessionStart()));
    return next;
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
    setSessionExpired(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(START_KEY);
  }, []);

  const finishInvite = useCallback(
    async (token: string, name: string, email: string, role: Role) => {
      const next = await authService.finishInvite(token, name, email, role);
      setSessionExpired(false);
      setUser(next);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(START_KEY, String(authService.getSessionStart()));
      return next;
    },
    [],
  );

  return (
    <AuthContext.Provider value={{ user, sessionExpired, login, logout, finishInvite }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth должен использоваться внутри AuthProvider');
  return ctx;
}
