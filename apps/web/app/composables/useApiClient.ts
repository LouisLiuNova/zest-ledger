export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function useApiClient() {
  const csrfToken = useState<string>('zest-csrf-token', () => '');
  const authState = useState<{
    checked: boolean;
    authenticated: boolean;
    initialized: boolean;
    username: string;
  }>('zest-auth-state', () => ({
    checked: false,
    authenticated: false,
    initialized: true,
    username: 'admin',
  }));
  const router = useRouter();

  async function request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined | null>;
    } = {},
  ): Promise<T> {
    const method = options.method ?? 'GET';
    let url = path;
    if (options.query) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(options.query)) {
        if (v !== undefined && v !== null && v !== '') {
          params.set(k, String(v));
        }
      }
      const qs = params.toString();
      if (qs) url += (url.includes('?') ? '&' : '?') + qs;
    }

    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (method !== 'GET' && csrfToken.value) {
      headers['X-CSRF-Token'] = csrfToken.value;
    }

    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;

    if (!res.ok) {
      const code = data?.error?.code || `HTTP_${res.status}`;
      const message = data?.error?.message || `请求失败 (${res.status})`;
      if (
        res.status === 401 &&
        import.meta.client &&
        path !== '/api/v1/auth/me' &&
        path !== '/api/v1/auth/login'
      ) {
        csrfToken.value = '';
        authState.value = {
          checked: true,
          authenticated: false,
          initialized: true,
          username: 'admin',
        };
        if (router.currentRoute.value.path !== '/login') {
          await navigateTo({
            path: '/login',
            query:
              router.currentRoute.value.fullPath !== '/'
                ? { redirect: router.currentRoute.value.fullPath }
                : undefined,
          });
        }
      }
      throw new ApiError(res.status, code, message, data?.error?.details);
    }

    return data as T;
  }

  return {
    csrfToken,
    request,
    get: <T>(path: string, query?: Record<string, string | number | boolean | undefined | null>) =>
      request<T>(path, { method: 'GET', query }),
    post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
    put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
    del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  };
}
