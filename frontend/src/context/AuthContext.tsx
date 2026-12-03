import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authApi, clearLegacyBrowserStorage, setMemoryTokens } from '../lib/api';
import { AdminUser, Employee, UserRole } from '../types';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes of UI inactivity

interface AuthContextType {
  user: AdminUser | Employee | null;
  role: UserRole | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginAdmin: (credentials: { username: string; password: string; otp_code?: string }) => Promise<any>;
  signupAdmin: (data: {
    name_or_id: string;
    mobile_number: string;
    designation: string;
    email?: string;
    password?: string;
    invite_secret?: string;
    admin_role?: 'super_admin' | 'poll_admin';
  }) => Promise<any>;
  loginEmployee: (data: { full_name: string; mobile_number: string }) => Promise<any>;
  requestEmployeeOtp: (data: { full_name: string; mobile_number: string }) => Promise<any>;
  verifyEmployeeOtp: (data: { mobile_number: string; otp: string }) => Promise<any>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [user, setUser] = useState<AdminUser | Employee | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const idleTimerRef = useRef<number | null>(null);

  const applyAuthenticatedSession = useCallback(
    (resolvedRole: UserRole, resolvedUser: AdminUser | Employee, access?: string | null, refresh?: string | null) => {
      clearLegacyBrowserStorage();
      if (access !== undefined) {
        setMemoryTokens(access, refresh ?? null);
        setToken(access);
      } else {
        setToken('cookie-session');
      }
      setRole(resolvedRole);
      setUser(resolvedUser);
    },
    []
  );

  const clearLocalSessionState = useCallback(() => {
    setMemoryTokens(null, null);
    clearLegacyBrowserStorage();
    setToken(null);
    setRole(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      if (res.role === 'admin') {
        applyAuthenticatedSession('admin', res.user);
      } else if (res.role === 'employee') {
        applyAuthenticatedSession('employee', res.employee);
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        clearLocalSessionState();
      }
    }
  }, [applyAuthenticatedSession, clearLocalSessionState]);

  useEffect(() => {
    let active = true;
    clearLegacyBrowserStorage();
    const hydrate = async () => {
      try {
        const res = await authApi.getMe();
        if (!active) return;
        if (res.role === 'admin') {
          applyAuthenticatedSession('admin', res.user);
        } else if (res.role === 'employee') {
          applyAuthenticatedSession('employee', res.employee);
        }
      } catch {
        if (active) {
          clearLocalSessionState();
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    hydrate();
    return () => {
      active = false;
    };
  }, [applyAuthenticatedSession, clearLocalSessionState]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Proceed with local cleanup even if session already expired
    } finally {
      clearLocalSessionState();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
  }, [clearLocalSessionState]);

  const logoutAll = useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      clearLocalSessionState();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
  }, [clearLocalSessionState]);

  // Idle inactivity protection (automatic session lock/logout after 30 minutes idle)
  useEffect(() => {
    if (!user) {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    const resetTimer = () => {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        logout();
      }, IDLE_TIMEOUT_MS);
    };

    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [user, logout]);

  const loginAdmin = async (credentials: { username: string; password: string; otp_code?: string }) => {
    const data = await authApi.adminLogin(credentials);
    if (data.mfa_required) {
      return data;
    }
    if (data.access) {
      applyAuthenticatedSession('admin', data.user, data.access, data.refresh);
    }
    return data;
  };

  const signupAdmin = async (data: {
    name_or_id: string;
    mobile_number: string;
    designation: string;
    email?: string;
    password?: string;
    invite_secret?: string;
    admin_role?: 'super_admin' | 'poll_admin';
  }) => {
    const res = await authApi.adminSignup(data);
    if (res.access) {
      const userRole: UserRole = res.role || 'admin';
      applyAuthenticatedSession(userRole, res.user, res.access, res.refresh);
    }
    return res;
  };

  const requestEmployeeOtp = async (data: { full_name: string; mobile_number: string }) => {
    const res = await authApi.employeeRequestOtp(data);
    if (res.access) {
      const userRole: UserRole = res.role || (res.user ? 'admin' : 'employee');
      const userData = res.user || res.employee;
      applyAuthenticatedSession(userRole, userData, res.access, res.refresh);
    }
    return res;
  };

  const loginEmployee = async (data: { full_name: string; mobile_number: string }) => {
    return await requestEmployeeOtp(data);
  };

  const verifyEmployeeOtp = async (data: { mobile_number: string; otp: string }) => {
    const res = await authApi.employeeVerifyOtp(data);
    const userRole: UserRole = res.role || (res.user ? 'admin' : 'employee');
    const userData = res.user || res.employee;
    applyAuthenticatedSession(userRole, userData, res.access, res.refresh);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        token,
        isAuthenticated: !!user,
        isLoading,
        loginAdmin,
        signupAdmin,
        loginEmployee,
        requestEmployeeOtp,
        verifyEmployeeOtp,
        refreshProfile,
        logout,
        logoutAll,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
