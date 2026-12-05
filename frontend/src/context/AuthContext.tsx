import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  authApi,
  clearAuthStorage,
  getTokenExpirationMs,
  SESSION_DURATION_MS,
} from '../lib/api';
import { AdminUser, Employee, UserRole } from '../types';

interface AuthContextType {
  user: AdminUser | Employee | null;
  role: UserRole | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginAdmin: (credentials: { username: string; password: string }) => Promise<void>;
  signupAdmin: (data: { name_or_id: string; mobile_number: string; designation: string; email?: string }) => Promise<any>;
  loginEmployee: (data: { full_name: string; mobile_number: string }) => Promise<any>;
  requestEmployeeOtp: (data: { full_name: string; mobile_number: string }) => Promise<any>;
  verifyEmployeeOtp: (data: { mobile_number: string; otp: string }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('cp_access_token'));
  const [role, setRole] = useState<UserRole | null>(() => (localStorage.getItem('cp_user_role') as UserRole) || null);
  const [user, setUser] = useState<AdminUser | Employee | null>(() => {
    const raw = localStorage.getItem('cp_user_data');
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const logout = useCallback(() => {
    clearAuthStorage();
    setToken(null);
    setRole(null);
    setUser(null);
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  }, []);

  const persistSession = useCallback(
    (access: string, refresh: string | undefined, userRole: UserRole, userData: AdminUser | Employee) => {
      const expiresAt = getTokenExpirationMs(access) ?? Date.now() + SESSION_DURATION_MS;
      localStorage.setItem('cp_access_token', access);
      if (refresh) {
        localStorage.setItem('cp_refresh_token', refresh);
      }
      localStorage.setItem('cp_user_role', userRole);
      localStorage.setItem('cp_user_data', JSON.stringify(userData));
      localStorage.setItem('cp_session_expires_at', String(expiresAt));
      setToken(access);
      setRole(userRole);
      setUser(userData);
    },
    []
  );

  useEffect(() => {
    const handleTokenRefreshed = (event: Event) => {
      const access = (event as CustomEvent<{ access?: string }>).detail?.access;
      if (access) {
        setToken(access);
      }
    };

    const handleSessionExpired = () => {
      setToken(null);
      setRole(null);
      setUser(null);
    };

    window.addEventListener('cp-token-refreshed', handleTokenRefreshed);
    window.addEventListener('cp-session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('cp-token-refreshed', handleTokenRefreshed);
      window.removeEventListener('cp-session-expired', handleSessionExpired);
    };
  }, []);

  useEffect(() => {
    const syncSessionWithServer = async () => {
      const storedToken = localStorage.getItem('cp_access_token');
      if (!storedToken) return;

      try {
        const res = await authApi.getMe();
        if (res.role === 'admin') {
          setUser(res.user);
          setRole('admin');
          localStorage.setItem('cp_user_data', JSON.stringify(res.user));
        } else if (res.role === 'employee') {
          setUser(res.employee);
          setRole('employee');
          localStorage.setItem('cp_user_data', JSON.stringify(res.employee));
        }
      } catch (err: any) {
        if (err.response?.status === 401) {
          clearAuthStorage();
          setUser(null);
          setRole(null);
          setToken(null);
        }
      }
    };

    syncSessionWithServer();
  }, []);

  // Enforce 24-hour login session expiration on active/idle tabs and after device sleep
  useEffect(() => {
    if (!token) return;

    const storedExpiry = Number(localStorage.getItem('cp_session_expires_at'));
    const tokenExpiry = getTokenExpirationMs(token);
    const expiresAt =
      tokenExpiry || (Number.isFinite(storedExpiry) && storedExpiry > 0 ? storedExpiry : Date.now() + SESSION_DURATION_MS);

    const remainingMs = expiresAt - Date.now();
    if (remainingMs <= 0) {
      logout();
      return;
    }

    const timer = window.setTimeout(() => {
      logout();
    }, remainingMs);

    const checkExpiryOnResume = () => {
      if (document.visibilityState === 'visible' && Date.now() >= expiresAt) {
        logout();
      }
    };

    window.addEventListener('focus', checkExpiryOnResume);
    document.addEventListener('visibilitychange', checkExpiryOnResume);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', checkExpiryOnResume);
      document.removeEventListener('visibilitychange', checkExpiryOnResume);
    };
  }, [token, logout]);

  const loginAdmin = async (credentials: { username: string; password: string }) => {
    const data = await authApi.adminLogin(credentials);
    persistSession(data.access, data.refresh, 'admin', data.user);
  };

  const signupAdmin = async (data: {
    name_or_id: string;
    mobile_number: string;
    designation: string;
    email?: string;
  }) => {
    const res = await authApi.adminSignup(data);
    if (res.access) {
      const userRole: UserRole = res.role || 'admin';
      persistSession(res.access, res.refresh, userRole, res.user);
    }
    return res;
  };

  const requestEmployeeOtp = async (data: { full_name: string; mobile_number: string }) => {
    const res = await authApi.employeeRequestOtp(data);
    if (res.access) {
      const userRole: UserRole = res.role || (res.user ? 'admin' : 'employee');
      const userData = res.user || res.employee;
      persistSession(res.access, res.refresh, userRole, userData);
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
    persistSession(res.access, res.refresh, userRole, userData);
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        loginAdmin,
        signupAdmin,
        loginEmployee,
        requestEmployeeOtp,
        verifyEmployeeOtp,
        logout,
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
