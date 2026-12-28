import {
  COMPANY_HEADER_DISPLAY,
  type AuthTokensDto,
} from '@erp/shared';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const ACCESS_KEY = 'erp_access_token';
const REFRESH_KEY = 'erp_refresh_token';
const COMPANY_KEY = 'erp_active_company_id';

export function getStoredTokens(): {
  accessToken: string | null;
  refreshToken: string | null;
  activeCompanyId: string | null;
} {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null, activeCompanyId: null };
  }
  return {
    accessToken: window.localStorage.getItem(ACCESS_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_KEY),
    activeCompanyId: window.localStorage.getItem(COMPANY_KEY),
  };
}

export function storeTokens(tokens: AuthTokensDto, activeCompanyId?: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  if (activeCompanyId) {
    window.localStorage.setItem(COMPANY_KEY, activeCompanyId);
  }
}

export function storeActiveCompanyId(companyId: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(COMPANY_KEY, companyId);
}

export function clearStoredAuth() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  window.localStorage.removeItem(COMPANY_KEY);
}

let refreshingPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshingPromise) return refreshingPromise;
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  refreshingPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clearStoredAuth();
        return null;
      }
      const data = (await res.json()) as AuthTokensDto;
      storeTokens(data);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshingPromise = null;
    }
  })();

  return refreshingPromise;
}

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  companyIdOverride?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { skipAuth, companyIdOverride, headers, ...rest } = options;
  const stored = getStoredTokens();

  const finalHeaders = new Headers(headers);
  if (!finalHeaders.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
    finalHeaders.set('Content-Type', 'application/json');
  }

  if (!skipAuth && stored.accessToken) {
    finalHeaders.set('Authorization', `Bearer ${stored.accessToken}`);
  }

  const companyId = companyIdOverride || stored.activeCompanyId;
  if (companyId) {
    finalHeaders.set(COMPANY_HEADER_DISPLAY, companyId);
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: finalHeaders,
  });

  if (res.status === 401 && !skipAuth && stored.refreshToken) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      finalHeaders.set('Authorization', `Bearer ${newAccess}`);
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: finalHeaders,
      });
    }
  }

  if (!res.ok) {
    let payload: unknown = undefined;
    try {
      payload = await res.json();
    } catch {
      // ignore non-json error body
    }
    const msg =
      typeof payload === 'object' &&
      payload !== null &&
      'message' in payload
        ? Array.isArray((payload as { message: unknown }).message)
          ? (payload as { message: string[] }).message.join(', ')
          : String((payload as { message: unknown }).message)
        : `HTTP ${res.status}`;
    throw new ApiError(msg, res.status, payload);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
