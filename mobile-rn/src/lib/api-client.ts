import { within } from './time-limit';

const DEFAULT_TIMEOUT_MS = 30_000;

export type Session = {
  accessToken: string;
  refreshToken: string;
};

export type SessionStore = {
  read(): Promise<Session | null>;
  write(session: Session): Promise<void>;
  clear(allowed?: () => boolean): Promise<void>;
  replace(previous: Session, next: Session | null): Promise<boolean>;
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  public?: boolean;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  signal?: AbortSignal;
  /** How long to wait for the answer, a token refresh included. 30 seconds when left out. */
  timeoutMs?: number;
  sessionGuard?: () => boolean;
  /** Keep the reply even if the session ended while waiting for it. The request is still never sent for another session. */
  acceptLateReply?: boolean;
};

export class ApiError extends Error {
  /** `key` is the server's name for the error, when it sends one. */
  constructor(public readonly status: number, message: string, public readonly key?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export type ApiClient = {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
};

export function bindApiToSession(api: ApiClient, sessionGuard: () => boolean): ApiClient {
  return { request: <T>(path: string, options?: RequestOptions) => api.request<T>(path, { ...options, sessionGuard }) };
}

function requireCurrentSession(guard?: () => boolean) {
  if (guard && !guard()) throw new ApiError(401, 'Session changed. Please sign in again.');
}

async function readBody(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!body) return undefined;

  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function messageOf(body: unknown, status: number): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(message)) return message.filter((part) => typeof part === 'string').join(' · ');
  return `Request failed (${status}).`;
}

export function createApiClient(
  baseUrl: string,
  store: SessionStore,
  transport: typeof fetch = (...args) => fetch(...args),
): ApiClient {
  let refreshing: { previous: Session; result: Promise<Session | null> } | undefined;
  let lastRotation: { previous: Session; next: Session } | undefined;

  function matches(first: Session | null | undefined, second: Session | null | undefined) {
    return Boolean(first && second && first.accessToken === second.accessToken && first.refreshToken === second.refreshToken);
  }

  async function send(path: string, options: RequestOptions, signal: AbortSignal, token?: string) {
    // Given up on while something else was awaited: nothing may be sent any more.
    if (signal.aborted) throw new Error('The request was stopped.');
    if (!baseUrl) {
      throw new Error('Set EXPO_PUBLIC_API_URL to connect to the Calorie Counter backend.');
    }

    const queryParts = Object.entries(options.query ?? {})
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    const relativePath = path.replace(/^\/+/, '');
    const url = `${baseUrl.replace(/\/+$/, '')}/${relativePath}`;
    const query = queryParts.length ? `${relativePath.includes('?') ? '&' : '?'}${queryParts.join('&')}` : '';
    const headers = new Headers({
      Accept: 'application/json',
      'X-Tz-Offset-Minutes': String(-new Date().getTimezoneOffset()),
    });
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const multipart = options.body instanceof FormData;
    if (options.body !== undefined && !multipart) {
      headers.set('Content-Type', 'application/json');
    }

    return transport(url + query, {
      method: options.method ?? 'GET',
      headers,
      signal,
      body: multipart ? options.body as FormData : JSON.stringify(options.body),
    });
  }

  // Has its own limit: several requests wait for one refresh, and one of them giving up must not stop it.
  const refresh = (previous: Session) => within(DEFAULT_TIMEOUT_MS, (signal) => refreshWith(previous, signal));

  async function refreshWith(previous: Session, signal: AbortSignal): Promise<Session | null> {
    const current = await store.read();
    if (!current) return null;
    if (!matches(current, previous)) {
      return matches(lastRotation?.previous, previous) && matches(lastRotation?.next, current) ? current : null;
    }

    const response = await send('auth/refresh', {
      method: 'POST',
      body: { refreshToken: current.refreshToken },
    }, signal);
    const body = await readBody(response);

    if ([400, 401, 403].includes(response.status)) {
      await store.replace(current, null);
      return null;
    }
    if (!response.ok) throw new ApiError(response.status, messageOf(body, response.status));

    const data = body as Partial<Session> | undefined;
    if (!data?.accessToken) throw new ApiError(502, 'The server did not return an access token.');

    const updated = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken || current.refreshToken,
    };
    if (!(await store.replace(current, updated))) return null;
    lastRotation = { previous: current, next: updated };
    return updated;
  }

  async function attempt<T>(path: string, options: RequestOptions, signal: AbortSignal): Promise<T> {
    requireCurrentSession(options.sessionGuard);
    const replyGuard = options.acceptLateReply ? undefined : options.sessionGuard;
    const previous = options.public ? null : await store.read();
    requireCurrentSession(options.sessionGuard);
    let response = await send(path, options, signal, previous?.accessToken);
    requireCurrentSession(replyGuard);
    if (previous && !signal.aborted && [401, 403].includes(response.status)) {
      if (!refreshing || !matches(refreshing.previous, previous)) {
        const result = refresh(previous).finally(() => {
          if (refreshing?.result === result) refreshing = undefined;
        });
        refreshing = { previous, result };
      }
      const updated = await refreshing.result;
      if (updated && matches(await store.read(), updated)) {
        requireCurrentSession(options.sessionGuard);
        response = await send(path, options, signal, updated.accessToken);
      }
    }

    const body = await readBody(response);
    requireCurrentSession(replyGuard);
    if (!response.ok) {
      const key = (body as { errorKey?: unknown } | null | undefined)?.errorKey;
      throw new ApiError(response.status, messageOf(body, response.status), typeof key === 'string' ? key : undefined);
    }
    return body as T;
  }

  return {
    request: <T>(path: string, options: RequestOptions = {}) => within(options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      (signal) => attempt<T>(path, options, signal), options.signal),
  };
}
