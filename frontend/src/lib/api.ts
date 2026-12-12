import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

const isVercelHost =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');
const API_BASE_URL = isVercelHost
  ? '/api/v1'
  : (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1');

let inMemoryAccessToken: string | null = null;
let activeBusinessIdHeader: string | null = null;
let onSessionExpired: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setApiAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function setApiBusinessId(businessId: string | null) {
  if (activeBusinessIdHeader !== businessId) {
    getCache.clear();
  }
  activeBusinessIdHeader = businessId;
}

export function registerSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

// Deduplicate concurrent GETs and cache GET responses briefly (10s) to cut backend load
const GET_CACHE_TTL_MS = 10_000;
const inflightGets = new Map<string, Promise<unknown>>();
const getCache = new Map<string, { expiresAt: number; response: unknown }>();
const rawGet = api.get.bind(api);

export function clearApiCache() {
  getCache.clear();
}

api.get = ((url: string, config?: Parameters<typeof rawGet>[1]) => {
  const key = `${activeBusinessIdHeader ?? ''}:${url}?${JSON.stringify(config?.params ?? {})}`;
  const cached = getCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.response) as ReturnType<typeof rawGet>;
  }
  const existing = inflightGets.get(key);
  if (existing) {
    return existing as ReturnType<typeof rawGet>;
  }
  const req = rawGet(url, config)
    .then((res) => {
      getCache.set(key, { expiresAt: Date.now() + GET_CACHE_TTL_MS, response: res });
      return res;
    })
    .finally(() => {
      inflightGets.delete(key);
    });
  inflightGets.set(key, req);
  return req;
}) as typeof api.get;

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (activeBusinessIdHeader) {
    config.headers['X-Business-Id'] = activeBusinessIdHeader;
  }
  return config;
});

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

api.interceptors.response.use(
  (response) => {
    const method = response.config.method?.toLowerCase();
    if (method && method !== 'get' && !response.config.url?.includes('/auth/refresh')) {
      getCache.clear();
    }
    return response;
  },
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    if (!original || original._retry) {
      return Promise.reject(error);
    }

    const url = original.url ?? '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (error.response?.status === 401 && !isAuthEndpoint) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post('/auth/refresh')
            .then((res) => {
              const nextToken = res.data?.data?.accessToken as string | undefined;
              if (nextToken) {
                setApiAccessToken(nextToken);
                return nextToken;
              }
              return null;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newToken = await refreshPromise;
        if (newToken) {
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        }
      } catch {
        setApiAccessToken(null);
        onSessionExpired?.();
      }
    }

    return Promise.reject(error);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string; details?: Array<{ message?: string }> } }
      | undefined;
    if (data?.error?.details?.length) {
      return data.error.details.map((d) => d.message).filter(Boolean).join('. ');
    }
    if (data?.error?.message) return data.error.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
