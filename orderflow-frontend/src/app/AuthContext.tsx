import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { STORAGE_KEYS } from "@/lib/apiClient";
import { getActiveBusiness, hasPermission } from "@/lib/permissions";
import type { BusinessSummary, PermissionCode, User } from "@/types/api";
import {
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  registerRequest,
} from "@/features/auth/api";
import type { LoginFormValues, RegisterFormValues } from "@/features/auth/schemas";

interface AuthContextValue {
  user: User | null;
  activeBusiness: BusinessSummary | null;
  loading: boolean;
  login: (values: LoginFormValues) => Promise<User>;
  register: (values: RegisterFormValues) => Promise<User>;
  logout: () => Promise<void>;
  switchBusiness: (businessId: string) => void;
  refreshUser: () => Promise<void>;
  can: (permission: PermissionCode) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.BUSINESS_ID)
  );
  const [loading, setLoading] = useState<boolean>(true);

  const persistSession = (access: string, refresh: string, nextUser: User) => {
    localStorage.setItem(STORAGE_KEYS.ACCESS, access);
    localStorage.setItem(STORAGE_KEYS.REFRESH, refresh);
    if (nextUser.businesses?.length) {
      const firstId = nextUser.businesses[0].id;
      localStorage.setItem(STORAGE_KEYS.BUSINESS_ID, firstId);
      setActiveBusinessId(firstId);
    }
    setUser(nextUser);
  };

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await fetchCurrentUser();
      setUser(me);
      if (me.businesses?.length && !localStorage.getItem(STORAGE_KEYS.BUSINESS_ID)) {
        localStorage.setItem(STORAGE_KEYS.BUSINESS_ID, me.businesses[0].id);
        setActiveBusinessId(me.businesses[0].id);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.ACCESS);
      localStorage.removeItem(STORAGE_KEYS.REFRESH);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (values: LoginFormValues): Promise<User> => {
    const res = await loginRequest(values);
    persistSession(res.access, res.refresh, res.user);
    return res.user;
  };

  const register = async (values: RegisterFormValues): Promise<User> => {
    const res = await registerRequest(values);
    persistSession(res.access, res.refresh, res.user);
    return res.user;
  };

  const logout = async (): Promise<void> => {
    await logoutRequest();
    localStorage.removeItem(STORAGE_KEYS.ACCESS);
    localStorage.removeItem(STORAGE_KEYS.REFRESH);
    localStorage.removeItem(STORAGE_KEYS.BUSINESS_ID);
    setActiveBusinessId(null);
    setUser(null);
  };

  const switchBusiness = (businessId: string) => {
    localStorage.setItem(STORAGE_KEYS.BUSINESS_ID, businessId);
    setActiveBusinessId(businessId);
  };

  const activeBusiness = getActiveBusiness(user, activeBusinessId);
  const can = (permission: PermissionCode) => hasPermission(user, activeBusiness, permission);

  return (
    <AuthContext.Provider
      value={{
        user,
        activeBusiness,
        loading,
        login,
        register,
        logout,
        switchBusiness,
        refreshUser,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
