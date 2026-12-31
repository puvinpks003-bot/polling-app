import axios, { AxiosRequestConfig } from 'axios';
import {
  AdminUser, Employee, Department, PollCategory, Poll,
  PollResults, PollComment, Notification, AuditLog,
  DashboardAnalytics, MovieTrailer, NowShowingMovie, MovieShowtime
} from '../types';

export const SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours

export function clearAuthStorage(): void {
  localStorage.removeItem('cp_access_token');
  localStorage.removeItem('cp_refresh_token');
  localStorage.removeItem('cp_user_role');
  localStorage.removeItem('cp_user_data');
  localStorage.removeItem('cp_session_expires_at');
}

export function getTokenExpirationMs(token: string | null): number | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function getStoredSessionExpiryMs(
  accessToken: string | null = localStorage.getItem('cp_access_token')
): number | null {
  const candidates: number[] = [];
  const stored = Number(localStorage.getItem('cp_session_expires_at'));
  if (Number.isFinite(stored) && stored > 0) candidates.push(stored);

  const accessExp = getTokenExpirationMs(accessToken);
  if (accessExp) candidates.push(accessExp);

  const refreshExp = getTokenExpirationMs(localStorage.getItem('cp_refresh_token'));
  if (refreshExp) candidates.push(refreshExp);

  return candidates.length > 0 ? Math.min(...candidates) : null;
}

export function isStoredSessionExpired(
  accessToken: string | null = localStorage.getItem('cp_access_token')
): boolean {
  if (!accessToken) return true;
  const expiresAt = getStoredSessionExpiryMs(accessToken);
  return expiresAt !== null && Date.now() >= expiresAt;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL
  ? `${import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, '')}/api/v1`
  : '/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/admin/login/',
  '/auth/admin/signup/',
  '/auth/employee/request-otp/',
  '/auth/employee/verify-otp/',
  '/auth/token/refresh/',
];

let refreshPromise: Promise<string | null> | null = null;

function expireClientSession(): void {
  clearAuthStorage();
  window.dispatchEvent(new Event('cp-session-expired'));
  if (!window.location.pathname.startsWith('/login')) {
    window.location.href = '/login';
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const refreshToken = localStorage.getItem('cp_refresh_token');
  if (!refreshToken) return null;

  // Hard 24-hour cap: never refresh a session that has already expired
  const refreshExp = getTokenExpirationMs(refreshToken);
  const storedExp = Number(localStorage.getItem('cp_session_expires_at'));
  const sessionCapMs = Math.min(
    ...(
      [
        refreshExp,
        Number.isFinite(storedExp) && storedExp > 0 ? storedExp : null,
      ].filter((v): v is number => v !== null)
    )
  );
  if (Number.isFinite(sessionCapMs) && Date.now() >= sessionCapMs) {
    return null;
  }

  refreshPromise = axios
    .post<{ access: string; refresh?: string }>(`${API_BASE}/auth/token/refresh/`, {
      refresh: refreshToken,
    })
    .then((res) => {
      const newAccess = res.data?.access;
      if (!newAccess) return null;
      localStorage.setItem('cp_access_token', newAccess);
      if (res.data?.refresh) {
        localStorage.setItem('cp_refresh_token', res.data.refresh);
      }
      const nextExp = getTokenExpirationMs(newAccess) ?? Date.now() + SESSION_DURATION_MS;
      const cappedExp = Number.isFinite(sessionCapMs) ? Math.min(nextExp, sessionCapMs) : nextExp;
      localStorage.setItem('cp_session_expires_at', String(cappedExp));
      window.dispatchEvent(new CustomEvent('cp-token-refreshed', { detail: { access: newAccess } }));
      return newAccess;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

// Request interceptor to append JWT token and immediately enforce 24-hour expiration
apiClient.interceptors.request.use((config) => {
  const requestUrl = config.url || '';
  const isAuthAction = AUTH_SKIP_REFRESH_PATHS.some((path) => requestUrl.includes(path));
  const token = localStorage.getItem('cp_access_token');
  if (token) {
    if (!isAuthAction && isStoredSessionExpired(token)) {
      expireClientSession();
      return Promise.reject(new axios.Cancel('Session expired after 24 hours. Please log in again.'));
    }
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to refresh expired tokens and only logout when session truly expires
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;
    const requestUrl = originalRequest?.url || '';
    const isAuthAction = AUTH_SKIP_REFRESH_PATHS.some((path) => requestUrl.includes(path));

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthAction) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers = {
          ...(originalRequest.headers || {}),
          Authorization: `Bearer ${newToken}`,
        };
        return apiClient(originalRequest);
      }

      expireClientSession();
    }
    return Promise.reject(error);
  }
);

// Auth Services
export const authApi = {
  adminLogin: async (data: { username: string; password: string }) => {
    const res = await apiClient.post('/auth/admin/login/', data);
    return res.data;
  },
  adminSignup: async (data: {
    name_or_id: string;
    mobile_number: string;
    designation: string;
    email?: string;
  }) => {
    const res = await apiClient.post('/auth/admin/signup/', data);
    return res.data;
  },
  employeeRequestOtp: async (data: { full_name: string; mobile_number: string }) => {
    const res = await apiClient.post('/auth/employee/request-otp/', data);
    return res.data;
  },
  employeeVerifyOtp: async (data: { mobile_number: string; otp: string }) => {
    const res = await apiClient.post('/auth/employee/verify-otp/', data);
    return res.data;
  },
  getMe: async () => {
    const res = await apiClient.get('/auth/me/');
    return res.data;
  },
};

// Admin User Management Services
export const adminApi = {
  list: async (params?: { is_active?: boolean | string; search?: string }) => {
    const res = await apiClient.get<AdminUser[] | { results: AdminUser[] }>('/admins/', { params });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  get: async (id: number) => {
    const res = await apiClient.get<AdminUser>(`/admins/${id}/`);
    return res.data;
  },
  create: async (data: {
    name_or_id: string;
    mobile_number: string;
    designation: string;
    email?: string | null;
    is_active?: boolean;
  }) => {
    const res = await apiClient.post<AdminUser>('/admins/', data);
    return res.data;
  },
  update: async (
    id: number,
    data: {
      name_or_id: string;
      mobile_number: string;
      designation: string;
      email?: string | null;
      is_active?: boolean;
    }
  ) => {
    const res = await apiClient.put<AdminUser>(`/admins/${id}/`, data);
    return res.data;
  },
  toggleStatus: async (id: number, is_active?: boolean) => {
    const res = await apiClient.patch<AdminUser>(`/admins/${id}/status/`, { is_active });
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/admins/${id}/`);
    return res.data;
  },
};

// Employee Management Services
export const employeeApi = {
  list: async (params?: { department?: number | string; is_active?: boolean | string; search?: string }) => {
    const res = await apiClient.get<Employee[] | { results: Employee[] }>('/employees/', { params });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  get: async (id: number) => {
    const res = await apiClient.get<Employee>(`/employees/${id}/`);
    return res.data;
  },
  create: async (data: Partial<Employee>) => {
    const res = await apiClient.post<Employee>('/employees/', data);
    return res.data;
  },
  update: async (id: number, data: Partial<Employee>) => {
    const res = await apiClient.put<Employee>(`/employees/${id}/`, data);
    return res.data;
  },
  toggleStatus: async (id: number, is_active?: boolean) => {
    const res = await apiClient.patch<Employee>(`/employees/${id}/status/`, { is_active });
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/employees/${id}/`);
    return res.data;
  },
  bulkImport: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<{ message: string; created_count: number; errors: string[] }>('/employees/bulk-import/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  getExportUrl: () => `${API_BASE}/employees/export/`,
};

// Department Services
export const departmentApi = {
  list: async () => {
    const res = await apiClient.get<Department[] | { results: Department[] }>('/departments/');
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  create: async (data: Partial<Department>) => {
    const res = await apiClient.post<Department>('/departments/', data);
    return res.data;
  },
  update: async (id: number, data: Partial<Department>) => {
    const res = await apiClient.put<Department>(`/departments/${id}/`, data);
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/departments/${id}/`);
    return res.data;
  },
};

// Category Services
export const categoryApi = {
  list: async () => {
    const res = await apiClient.get<PollCategory[] | { results: PollCategory[] }>('/categories/');
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  create: async (data: Partial<PollCategory>) => {
    const res = await apiClient.post<PollCategory>('/categories/', data);
    return res.data;
  },
};

// Poll Services
export const pollApi = {
  list: async (params?: { status?: string; category?: number | string; search?: string; filter?: string }) => {
    const res = await apiClient.get<Poll[] | { results: Poll[] }>('/polls/', { params });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  get: async (id: number) => {
    const res = await apiClient.get<Poll>(`/polls/${id}/`);
    return res.data;
  },
  create: async (data: any) => {
    const res = await apiClient.post<Poll>('/polls/', data);
    return res.data;
  },
  update: async (id: number, data: any) => {
    const res = await apiClient.put<Poll>(`/polls/${id}/`, data);
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/polls/${id}/`);
    return res.data;
  },
  publish: async (id: number, forceActive = false) => {
    const res = await apiClient.post<Poll>(`/polls/${id}/publish/`, { force_active: forceActive });
    return res.data;
  },
  close: async (id: number) => {
    const res = await apiClient.post<Poll>(`/polls/${id}/close/`);
    return res.data;
  },
  reopen: async (id: number, end_datetime?: string) => {
    const res = await apiClient.post<Poll>(`/polls/${id}/reopen/`, { end_datetime });
    return res.data;
  },
  duplicate: async (id: number) => {
    const res = await apiClient.post<Poll>(`/polls/${id}/duplicate/`);
    return res.data;
  },
  resetVote: async (id: number, employeeId: number) => {
    const res = await apiClient.post<{ message: string; employee_id: number; deleted_count: number }>(`/polls/${id}/reset-vote/`, { employee_id: employeeId });
    return res.data;
  },
  vote: async (id: number, payload: { option_ids?: number[]; option_id?: number; rating_value?: number }) => {
    const res = await apiClient.post(`/polls/${id}/vote/`, payload);
    return res.data;
  },
  getResults: async (id: number) => {
    const res = await apiClient.get<PollResults>(`/polls/${id}/results/`);
    return res.data;
  },
  getVotingHistory: async () => {
    const res = await apiClient.get<Poll[]>('/voting/history/');
    return res.data;
  },
  resolveImages: async (theme: string, options: string[], title = '', description = '') => {
    const res = await apiClient.post<{ images: Record<string, string> }>('/polls/resolve-images/', {
      theme,
      title,
      description,
      options,
    });
    return res.data?.images || {};
  },
  resolveTrailer: async (movie: string): Promise<MovieTrailer> => {
    const res = await apiClient.post<MovieTrailer>('/polls/resolve-trailer/', { movie });
    return res.data;
  },
};

// Comment Services
export const commentApi = {
  list: async (pollId: number) => {
    const res = await apiClient.get<PollComment[] | { results: PollComment[] }>('/comments/', { params: { poll: pollId } });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  create: async (data: { poll: number; comment: string; is_anonymous?: boolean }) => {
    const res = await apiClient.post<PollComment>('/comments/', data);
    return res.data;
  },
};

// Analytics Services
export const analyticsApi = {
  getDashboard: async () => {
    const res = await apiClient.get<DashboardAnalytics>('/analytics/dashboard/');
    return res.data;
  },
  getReportExportUrl: (pollId?: number, format: 'excel' | 'pdf' = 'excel') => {
    const token = localStorage.getItem('cp_access_token') || '';
    const params = new URLSearchParams();
    if (pollId) params.append('poll_id', String(pollId));
    if (format) params.append('format', format);
    if (token) params.append('token', token);
    return `${API_BASE}/reports/export/?${params.toString()}`;
  },
  downloadReport: async (pollId?: number, format: 'excel' | 'pdf' = 'excel') => {
    const params: Record<string, any> = { format };
    if (pollId) params.poll_id = pollId;
    const res = await apiClient.get('/reports/export/', {
      params,
      responseType: 'blob',
    });
    const extension = format === 'pdf' ? 'pdf' : 'xlsx';
    const defaultFilename = pollId
      ? `Poll_${pollId}_Report.${extension}`
      : `SG_ONE_System_Report.${extension}`;

    const blob = new Blob([res.data], {
      type: format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};

// Notification Services
export const notificationApi = {
  list: async () => {
    const res = await apiClient.get<Notification[] | { results: Notification[] }>('/notifications/');
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  markRead: async (id: number) => {
    const res = await apiClient.post(`/notifications/${id}/mark_read/`);
    return res.data;
  },
  markAllRead: async () => {
    const res = await apiClient.post('/notifications/mark-all-read/');
    return res.data;
  },
};

// Audit Log Services
export const auditLogApi = {
  list: async () => {
    const res = await apiClient.get<AuditLog[] | { results: AuditLog[] }>('/audit-logs/');
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
};

// Public Login Poster Wall Services (zero PII — movie poster URLs only)
export const publicApi = {
  getPosterWall: async (): Promise<string[]> => {
    const res = await apiClient.get<{ images?: string[] }>('/public/poster-wall/');
    const list = res.data?.images;
    return Array.isArray(list)
      ? list.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
      : [];
  },
};

// Now Showing in Erode (BookMyShow Integration) Services
export const moviesApi = {
  list: async (params?: { language?: string; include_inactive?: boolean; city?: string }) => {
    const res = await apiClient.get<NowShowingMovie[] | { results: NowShowingMovie[] }>('/movies/', {
      params,
    });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  get: async (id: number) => {
    const res = await apiClient.get<NowShowingMovie>(`/movies/${id}/`);
    return res.data;
  },
  create: async (data: Partial<NowShowingMovie>) => {
    const res = await apiClient.post<NowShowingMovie>('/movies/', data);
    return res.data;
  },
  update: async (id: number, data: Partial<NowShowingMovie>) => {
    const res = await apiClient.patch<NowShowingMovie>(`/movies/${id}/`, data);
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/movies/${id}/`);
    return res.data;
  },
  resolvePoster: async (id: number) => {
    const res = await apiClient.post<NowShowingMovie>(`/movies/${id}/resolve-poster/`);
    return res.data;
  },
  resolveMissingPosters: async () => {
    const res = await apiClient.post<NowShowingMovie[]>('/movies/resolve-missing-posters/');
    return Array.isArray(res.data) ? res.data : [];
  },
  tmdbStatus: async () => {
    const res = await apiClient.get<{
      configured: boolean;
      seats_enabled?: boolean;
      tmdb_configured?: boolean;
      apify_configured?: boolean;
      last_synced_at?: string | null;
      last_source?: string | null;
      last_summary?: { created: number; updated: number; skipped: number; fetched: number } | null;
      age_hours?: number | null;
      is_stale?: boolean;
      schedule?: string;
      timezone?: string;
      schedule_label?: string;
    }>('/movies/tmdb-status/');
    return res.data;
  },
  tmdbDiscover: async () => {
    const res = await apiClient.get<{ movies: Partial<NowShowingMovie>[] }>('/movies/tmdb-discover/');
    return res.data;
  },
  syncTmdb: async (maxAdd = 8) => {
    const res = await apiClient.post<{
      created: number;
      updated: number;
      skipped: number;
      fetched: number;
      synced_at?: string;
      movies: NowShowingMovie[];
    }>('/movies/sync-tmdb/', { max_add: maxAdd });
    return res.data;
  },
  dailySync: async (options?: {
    max_add?: number;
    force?: boolean;
    skip_seats?: boolean;
    include_district?: boolean;
    include_tmdb?: boolean;
  }) => {
    const res = await apiClient.post<{
      provider?: string;
      created: number;
      updated: number;
      activated?: number;
      deactivated?: number;
      movies_found?: number;
      showtimes_upserted?: number;
      skipped: number;
      fetched: number;
      skipped_fresh?: boolean;
      last_synced_at?: string | null;
      synced_at?: string;
      source?: string;
    }>('/movies/daily-sync/', options ?? {});
    return res.data;
  },
};

export const showtimesApi = {
  list: async (params?: { movie?: number; show_date?: string }) => {
    const res = await apiClient.get<MovieShowtime[] | { results: MovieShowtime[] }>('/showtimes/', {
      params,
    });
    return Array.isArray(res.data) ? res.data : (res.data.results || []);
  },
  create: async (data: Partial<MovieShowtime>) => {
    const res = await apiClient.post<MovieShowtime>('/showtimes/', data);
    return res.data;
  },
  update: async (id: number, data: Partial<MovieShowtime>) => {
    const res = await apiClient.patch<MovieShowtime>(`/showtimes/${id}/`, data);
    return res.data;
  },
  delete: async (id: number) => {
    const res = await apiClient.delete(`/showtimes/${id}/`);
    return res.data;
  },
};
