// Determine the API base URL — NEXT_PUBLIC_API_URL must include /api suffix
// e.g. http://localhost:4000/api
function getApiBaseUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && envUrl.startsWith('http')) {
    // Strip trailing slash, ensure /api suffix
    const clean = envUrl.replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }
  // Fallback for local development
  return 'http://localhost:4000/api';
}

const API_BASE_URL = getApiBaseUrl();

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
}

// Shape returned by the NestJS TransformInterceptor
interface WrappedResponse<T> {
  data: T;
  meta?: { timestamp: string; [key: string]: unknown };
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private buildUrl(path: string, params?: Record<string, string | number | boolean | undefined>): string {
    // Ensure baseUrl never has a trailing slash before appending path
    const base = this.baseUrl.replace(/\/+$/, '');
    // Ensure path starts with /
    const safePath = path.startsWith('/') ? path : `/${path}`;
    const fullUrl = `${base}${safePath}`;

    // Validate before constructing URL object
    if (!fullUrl.startsWith('http')) {
      throw new Error(`Invalid API URL: "${fullUrl}". Check NEXT_PUBLIC_API_URL environment variable.`);
    }

    const url = new URL(fullUrl);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      });
    }
    return url.toString();
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, params, headers, ...rest } = options;

    const url = this.buildUrl(path, params);

    // Auto-attach admin token for /admin endpoints when present in localStorage
    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(headers as Record<string, string> | undefined),
    };

    if (typeof window !== 'undefined' && path.startsWith('/admin')) {
      const adminToken = window.localStorage.getItem('admin_api_token');
      if (adminToken && !requestHeaders['Authorization']) {
        requestHeaders['Authorization'] = `Bearer ${adminToken}`;
      }
    }

    const response = await fetch(url, {
      ...rest,
      headers: requestHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({ message: 'Request failed' }));
      // Handle both wrapped { data: { message } } and plain { message } error shapes
      const message =
        errorBody?.data?.message ||
        errorBody?.message ||
        (Array.isArray(errorBody?.data?.message) ? errorBody.data.message.join(', ') : null) ||
        'Request failed';
      throw new ApiError(response.status, message);
    }

    const json = await response.json();

    // Unwrap NestJS TransformInterceptor envelope: { data: T, meta: {...} }
    if (json && typeof json === 'object' && 'data' in json && 'meta' in json) {
      return (json as WrappedResponse<T>).data;
    }

    return json as T;
  }

  async get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>(path, { method: 'GET', params });
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: 'POST', body });
  }

  async put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: 'PUT', body });
  }

  async delete<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'DELETE' });
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
