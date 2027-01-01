export type AuthRoute = '/login' | '/register' | '/security';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  currentSessionId: string;
}

export interface SessionRecord {
  id: string;
  deviceLabel: string;
  ipLabel: string;
  rememberMe: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  message?: string;
  code?: string;
  fieldErrors?: Record<string, string>;
  data: T;
}

export interface NoticeBanner {
  type: 'success' | 'error' | 'info';
  text: string;
}
