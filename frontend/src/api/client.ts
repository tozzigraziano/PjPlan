import axios, { type AxiosAdapter, type AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Richiesta già ripetuta dopo un refresh: un nuovo 401 non scatena un altro refresh. */
    _retried?: boolean;
  }
}

interface Envelope<T> {
  data: T | null;
  error: { message: string; code: string } | null;
}

/** Errore normalizzato dall'envelope { data, error } del backend. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Secondi indicati dall'header Retry-After (es. 429 ACCOUNT_LOCKED). */
  readonly retryAfter: number | null;

  constructor(status: number, code: string, message: string, retryAfter: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const axiosError = error as AxiosError<Envelope<unknown>>;
  const response = axiosError?.response;
  if (!response) return new ApiError(0, 'NETWORK_ERROR', axiosError?.message ?? 'Network error');
  const body = response.data;
  const retryHeader = response.headers?.['retry-after'];
  const retryAfter = retryHeader !== undefined && retryHeader !== null ? Number(retryHeader) : null;
  return new ApiError(
    response.status,
    body?.error?.code ?? `HTTP_${response.status}`,
    body?.error?.message ?? axiosError.message,
    Number.isFinite(retryAfter) ? retryAfter : null,
  );
}

// Endpoint di autenticazione: un loro 401 non va gestito con un refresh
const AUTH_ENDPOINTS = ['/auth/login', '/auth/refresh', '/auth/logout'];
const isAuthEndpoint = (url: string | undefined) => AUTH_ENDPOINTS.some((path) => url?.endsWith(path));

export type ApiMutationMethod = 'post' | 'put' | 'delete';

export interface ApiClientOptions {
  baseURL: string;
  getAccessToken: () => string | null;
  setAccessToken: (token: string) => void;
  /** Chiamata quando il refresh fallisce: la sessione è terminata (logout forzato). */
  onAuthFailure: () => void;
  /** Chiamata dopo ogni scrittura (POST/PUT/DELETE) andata a buon fine. */
  onMutation?: (method: ApiMutationMethod, url: string) => void;
  adapter?: AxiosAdapter;
}

export interface ApiClient {
  http: AxiosInstance;
  /** Refresh single-flight: richieste concorrenti condividono la stessa chiamata a /auth/refresh. */
  refresh: () => Promise<string>;
  get: <T>(url: string, params?: Record<string, unknown>) => Promise<T>;
  post: <T>(url: string, body?: unknown) => Promise<T>;
  put: <T>(url: string, body?: unknown) => Promise<T>;
  del: <T>(url: string) => Promise<T>;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const http = axios.create({ baseURL: options.baseURL, withCredentials: true, adapter: options.adapter });
  let refreshing: Promise<string> | null = null;

  const refresh = (): Promise<string> => {
    refreshing ??= http
      .post<Envelope<{ access_token: string }>>('/auth/refresh')
      .then((response) => {
        const token = response.data.data!.access_token;
        options.setAccessToken(token);
        return token;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  };

  http.interceptors.request.use((config) => {
    const token = options.getAccessToken();
    if (token && !isAuthEndpoint(config.url)) config.headers.set('Authorization', `Bearer ${token}`);
    return config;
  });

  http.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      // Con responseType 'blob' anche il corpo dell'errore è un Blob: si ricostruisce l'envelope { data, error }
      const body: unknown = error.response?.data;
      if (error.response && body instanceof Blob) {
        try {
          error.response.data = JSON.parse(await body.text());
        } catch {
          error.response.data = undefined;
        }
      }
      const config = error.config as AxiosRequestConfig | undefined;
      if (error.response?.status === 401 && config && !config._retried && !isAuthEndpoint(config.url)) {
        config._retried = true;
        try {
          await refresh();
        } catch {
          options.onAuthFailure();
          throw toApiError(error);
        }
        return http.request(config);
      }
      throw toApiError(error);
    },
  );

  const unwrap = async <T>(promise: Promise<{ data: Envelope<T> }>): Promise<T> => {
    const response = await promise;
    return response.data.data as T;
  };

  // Le scritture riuscite sono notificate (es. per invalidare le cache condivise delle viste)
  const mutate = async <T>(method: ApiMutationMethod, url: string, promise: Promise<{ data: Envelope<T> }>): Promise<T> => {
    const result = await unwrap<T>(promise);
    options.onMutation?.(method, url);
    return result;
  };

  return {
    http,
    refresh,
    get: <T>(url: string, params?: Record<string, unknown>) => unwrap<T>(http.get(url, { params })),
    post: <T>(url: string, body?: unknown) => mutate<T>('post', url, http.post(url, body ?? {})),
    put: <T>(url: string, body?: unknown) => mutate<T>('put', url, http.put(url, body ?? {})),
    del: <T>(url: string) => mutate<T>('delete', url, http.delete(url)),
  };
}
