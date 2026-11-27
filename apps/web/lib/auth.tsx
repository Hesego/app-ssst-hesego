'use client';

import type { AuthUser, LoginResponse, Role } from '@hesego/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { login as apiLogin, logout as apiLogout, refreshSession, setSessionListener } from './api';

type Estado = 'cargando' | 'anonimo' | 'autenticado';

interface AuthContextValue {
  estado: Estado;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  tieneRol: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [estado, setEstado] = useState<Estado>('cargando');

  useEffect(() => {
    const apply = (session: LoginResponse | null) => {
      setUser(session?.user ?? null);
      setEstado(session ? 'autenticado' : 'anonimo');
    };
    setSessionListener(apply);
    void refreshSession().then((session) => {
      if (!session) setEstado('anonimo');
    });
    return () => setSessionListener(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    await apiLogin(email, password);
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
  }, []);

  const tieneRol = useCallback(
    (...roles: Role[]) => Boolean(user && roles.includes(user.role)),
    [user],
  );

  const value = useMemo(
    () => ({ estado, user, login, logout, tieneRol }),
    [estado, user, login, logout, tieneRol],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
