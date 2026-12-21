import { AccountType, AppAccount, ContactMessage, User } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const parsed = isJson ? await response.json() : null;

    if (!response.ok) {
      const errorMsg =
        (parsed && typeof parsed.error === 'string' && parsed.error) ||
        `تعذر إتمام الطلب (رمز الحالة: ${response.status})`;
      return { ok: false, status: response.status, data: parsed, error: errorMsg };
    }

    return { ok: true, status: response.status, data: parsed, error: '' };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'تعذر الاتصال بخادم الخلفية (Flask API). تأكد من تشغيل الخادم.',
    };
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL || window.location.origin;
}

export const api = {
  // Health
  health: () => apiRequest<{ status: string; service: string }>('/api/health'),

  // Auth
  me: () => apiRequest<{ authenticated: boolean; user: User | null }>('/api/auth/me'),
  login: (username: string, password: string) =>
    apiRequest<{ success: boolean; user: User; message: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (username: string, password: string, email?: string) =>
    apiRequest<{ success: boolean; message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, email: email || '' }),
    }),
  logout: () =>
    apiRequest<{ success: boolean; message: string }>('/api/auth/logout', {
      method: 'POST',
    }),
  updateProfile: (email: string) =>
    apiRequest<{ success: boolean; user: User; message: string }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ email }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ success: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  deleteOwnAccount: () =>
    apiRequest<{ success: boolean; message: string }>('/api/auth/account', {
      method: 'DELETE',
    }),

  // Vault Accounts (server-side owner scoped)
  listAccounts: (category?: AccountType) => {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    return apiRequest<{ success: boolean; accounts: AppAccount[] }>(`/api/accounts${query}`);
  },
  createAccount: (payload: {
    accountType: AccountType;
    appName?: string;
    appUsername?: string;
    email?: string;
    appUrl?: string;
    password: string;
    remind6Months?: boolean;
  }) =>
    apiRequest<{ success: boolean; account: AppAccount; message: string }>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAccount: (
    id: number,
    payload: {
      appName?: string;
      appUsername?: string;
      email?: string;
      appUrl?: string;
      password?: string;
      remind6Months?: boolean;
    }
  ) =>
    apiRequest<{ success: boolean; account: AppAccount; message: string }>(`/api/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  revealPassword: (id: number) =>
    apiRequest<{ success: boolean; password: string }>(`/api/accounts/${id}/reveal`, {
      method: 'POST',
    }),
  deleteAccount: (id: number) =>
    apiRequest<{ success: boolean; message: string }>(`/api/accounts/${id}`, {
      method: 'DELETE',
    }),

  // Contact
  submitContact: (payload: {
    name: string;
    email: string;
    category: string;
    subject: string;
    message: string;
  }) =>
    apiRequest<{ success: boolean; id: number; emailRelayed: boolean; message: string }>(
      '/api/contact',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // Admin (strictly server-side enforced; never exposes password hashes or vault secrets)
  adminListUsers: () =>
    apiRequest<{ success: boolean; users: User[]; totalAccounts: number }>('/api/admin/users'),
  adminDeleteUser: (id: number) =>
    apiRequest<{ success: boolean; message: string }>(`/api/admin/users/${id}`, {
      method: 'DELETE',
    }),
  adminListMessages: () =>
    apiRequest<{ success: boolean; messages: ContactMessage[] }>('/api/admin/messages'),
  adminMarkMessageRead: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/messages/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  adminDeleteMessage: (id: string) =>
    apiRequest<{ success: boolean; message: string }>(
      `/api/admin/messages/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
};
