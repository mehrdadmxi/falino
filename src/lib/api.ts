import type { ApiResult, SessionRecord, UserProfile } from '../types/auth';

async function requestApi<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'FaalinoAuth');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const response = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin',
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      ok: response.ok && json.ok !== false,
      status: response.status,
      message: typeof json.message === 'string' ? json.message : undefined,
      code: typeof json.code === 'string' ? json.code : undefined,
      fieldErrors:
        json.fieldErrors && typeof json.fieldErrors === 'object'
          ? (json.fieldErrors as Record<string, string>)
          : undefined,
      data: json as T,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.',
      data: {} as T,
    };
  }
}

export const authApi = {
  register(payload: { fullName: string; email: string; password: string }) {
    return requestApi<{ user?: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string; rememberMe: boolean }) {
    return requestApi<{ user?: UserProfile; retryAfterSeconds?: number }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return requestApi('/api/auth/logout', { method: 'POST' });
  },

  session() {
    return requestApi<{ authenticated: boolean; user: UserProfile | null }>('/api/auth/session');
  },

  me() {
    return requestApi<{ user: UserProfile }>('/api/auth/me');
  },

  listSessions() {
    return requestApi<{ sessions: SessionRecord[] }>('/api/account/sessions');
  },

  revokeSession(sessionId: string) {
    return requestApi<{ revokedCurrent?: boolean }>(
      `/api/account/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    );
  },

  revokeOtherSessions() {
    return requestApi<{ revokedCount?: number }>('/api/account/sessions/revoke-others', {
      method: 'POST',
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    revokeOtherSessions: boolean;
  }) {
    return requestApi<{ revokedCount?: number; updatedAt?: string }>('/api/account/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
