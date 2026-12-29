'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type {
  AuthLoginResponse,
  IrModuleDto,
  LoginInput,
  ModuleActionResponse,
  UserDto,
} from '@erp/shared';
import {
  apiFetch,
  clearStoredAuth,
  getStoredTokens,
  storeActiveCompanyId,
  storeTokens,
} from './api-client';

interface AuthContextValue {
  user: UserDto | null;
  modules: IrModuleDto[];
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  logout: () => void;
  switchCompany: (companyId: string) => Promise<void>;
  refreshModules: (companyIdOverride?: string) => Promise<void>;
  installModule: (key: string) => Promise<ModuleActionResponse>;
  uninstallModule: (key: string) => Promise<ModuleActionResponse>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [modules, setModules] = useState<IrModuleDto[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshModules = useCallback(async (companyIdOverride?: string) => {
    const list = await apiFetch<IrModuleDto[]>('/apps', { companyIdOverride });
    setModules(list);
  }, []);

  useEffect(() => {
    const { accessToken, refreshToken } = getStoredTokens();
    if (!accessToken && !refreshToken) {
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const me = await apiFetch<UserDto>('/auth/me');
        setUser(me);
        storeActiveCompanyId(me.activeCompanyId);
        await refreshModules(me.activeCompanyId);
      } catch {
        clearStoredAuth();
        setUser(null);
        setModules([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshModules]);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await apiFetch<AuthLoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
        skipAuth: true,
      });
      storeTokens(res.tokens, res.user.activeCompanyId);
      setUser(res.user);
      await refreshModules(res.user.activeCompanyId);
    },
    [refreshModules],
  );

  const logout = useCallback(() => {
    clearStoredAuth();
    setUser(null);
    setModules([]);
  }, []);

  const switchCompany = useCallback(
    async (companyId: string) => {
      const updatedUser = await apiFetch<UserDto>('/auth/me', {
        companyIdOverride: companyId,
      });
      storeActiveCompanyId(updatedUser.activeCompanyId);
      setUser(updatedUser);
      await refreshModules(updatedUser.activeCompanyId);
    },
    [refreshModules],
  );

  const installModule = useCallback(
    async (key: string) => {
      const res = await apiFetch<ModuleActionResponse>(`/apps/${key}/install`, {
        method: 'POST',
      });
      await refreshModules();
      return res;
    },
    [refreshModules],
  );

  const uninstallModule = useCallback(
    async (key: string) => {
      const res = await apiFetch<ModuleActionResponse>(
        `/apps/${key}/uninstall`,
        { method: 'POST' },
      );
      await refreshModules();
      return res;
    },
    [refreshModules],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        modules,
        loading,
        login,
        logout,
        switchCompany,
        refreshModules,
        installModule,
        uninstallModule,
      }}
    >
      <React.Fragment key={user?.activeCompanyId || 'anon'}>
        {children}
      </React.Fragment>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
