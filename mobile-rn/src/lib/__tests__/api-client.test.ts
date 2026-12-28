import { type ApiClient, bindApiToSession, createApiClient } from '../api-client';
import { createAccountApi, initialDestination, restoreProfile } from '../../features/account/api';
import { createRecipeApi } from '../../features/recipes/api';

const expired = { accessToken: 'old', refreshToken: 'refresh' };
const renewed = { accessToken: 'new', refreshToken: 'rotated' };

function response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function setup(transport: typeof fetch) {
  let session: typeof expired | null = expired;
  const read = jest.fn(async () => session);
  const write = jest.fn(async (value: typeof expired) => { session = value; });
  const clear = jest.fn(async () => { session = null; });
  const replace = async (previous: typeof expired, next: typeof expired | null) => {
    if (session !== previous) return false;
    session = next;
    return true;
  };
  const api = createApiClient('https://test.invalid/', { read, write, clear, replace }, transport);
  return { api, read, write, clear };
}

test('refreshes once for concurrent requests and stores the rotated token', async () => {
  const transport: typeof fetch = jest.fn(async (url, init) => {
    if (String(url).endsWith('auth/refresh')) {
      expect(JSON.parse(String(init?.body))).toEqual({ refreshToken: 'refresh' });
      return response(200, renewed);
    }
    const token = new Headers(init?.headers).get('authorization');
    return token === 'Bearer new' ? response(200, { ok: true }) : response(401, {});
  });
  const { api, read } = setup(transport);
  await expect(Promise.all([api.request('api/Diary'), api.request('api/Today')]))
    .resolves.toEqual([{ ok: true }, { ok: true }]);
  expect(transport).toHaveBeenCalledTimes(5);
  await expect(read()).resolves.toEqual(renewed);
});

test('stops after rejected refresh and clears invalid credentials', async () => {
  const transport: typeof fetch = jest.fn(async () => response(401, { message: 'Expired' }));
  const { api, read } = setup(transport);
  await expect(api.request('api/Diary')).rejects.toMatchObject({ status: 401 });
  expect(transport).toHaveBeenCalledTimes(2);
  await expect(read()).resolves.toBeNull();
});

test('keeps the stored session during a temporary refresh outage', async () => {
  const { api, read } = setup(async (url) =>
    String(url).endsWith('auth/refresh') ? response(503, {}) : response(401, {}));
  await expect(api.request('api/Diary')).rejects.toMatchObject({ status: 503 });
  await expect(read()).resolves.toEqual(expired);
});

test('does not refresh public sign-in failures', async () => {
  const transport: typeof fetch = jest.fn(async () => response(401, { message: 'Invalid login' }));
  const { api } = setup(transport);
  await expect(api.request('auth/login', { method: 'POST', public: true }))
    .rejects.toMatchObject({ message: 'Invalid login' });
  expect(transport).toHaveBeenCalledTimes(1);
});

test('restores the backend profile before deciding which screen to show', async () => {
  const profile = { id: 25, displayName: 'Lan', isProfileComplete: true };
  const { api, read } = setup(async () => response(200, profile));
  expect(initialDestination(undefined)).toBe('loading');
  expect(initialDestination(await restoreProfile(api, read))).toBe('tabs');
  expect(initialDestination({ ...profile, isProfileComplete: false })).toBe('onboarding');
  expect(initialDestination(null)).toBe('sign-in');
});

test('does not replay an old request after a different user signs in', async () => {
  let rejectOld!: (value: Response) => void;
  let started!: () => void;
  const firstRequest = new Promise<void>((resolve) => { started = resolve; });
  const transport: typeof fetch = jest.fn(async (_url, init) => {
    if (new Headers(init?.headers).get('authorization') !== 'Bearer old') return response(200, { wrongUser: true });
    started();
    return new Promise<Response>((resolve) => { rejectOld = resolve; });
  });
  const { api, write } = setup(transport);
  const request = api.request('api/Diary');
  await firstRequest;
  await write({ accessToken: 'another-user', refreshToken: 'another-session' });
  rejectOld(response(401, {}));
  await expect(request).rejects.toMatchObject({ status: 401 });
  expect(transport).toHaveBeenCalledTimes(1);
}, 500);

test('encodes query parameters without changing the API base path', async () => {
  const transport: typeof fetch = jest.fn(async () => response(200, { items: [] }));
  const { api } = setup(transport);
  await api.request('api/Food', { query: { search: 'Bánh & cơm', includeAll: true, unused: undefined } });
  expect(transport).toHaveBeenCalledWith(
    'https://test.invalid/api/Food?search=B%C3%A1nh%20%26%20c%C6%A1m&includeAll=true',
    expect.objectContaining({ method: 'GET' }),
  );
});

test('rejects the second step of a mutation after its account is replaced', async () => {
  let generation = 1;
  const transport: typeof fetch = jest.fn(async () => response(200, { ok: true }));
  const { api, write } = setup(transport);
  const original = bindApiToSession(api, () => generation === 1);
  await write({ accessToken: 'another-user', refreshToken: 'another-session' });
  generation += 1;

  await expect(original.request('users/profile', { method: 'PATCH', body: { displayName: 'Previous user' } }))
    .rejects.toThrow('Session changed');
  expect(transport).not.toHaveBeenCalled();
});

describe('a server that never answers', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });
  const never = () => new Promise<Response>(() => undefined);
  const isLost = { name: 'TypeError', message: 'Network request failed' };

  test.each([[undefined, 30_000], [120_000, 120_000]])('with timeoutMs %s is given up after %i ms', async (timeoutMs, limit) => {
    const transport = jest.fn((..._args: Parameters<typeof fetch>) => never());
    const settled = jest.fn();
    const request = setup(transport).api.request('api/Diary', { timeoutMs });
    request.catch(settled);
    await jest.advanceTimersByTimeAsync(limit - 1);
    expect(settled).not.toHaveBeenCalled();
    expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await expect(request).rejects.toMatchObject(isLost);
    expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  test('is given up while its answer is still being read', async () => {
    const { api } = setup(async () => ({ ok: true, status: 200, text: () => new Promise(() => undefined) }) as unknown as Response);
    const failed = expect(api.request('api/Diary')).rejects.toMatchObject(isLost);
    await jest.advanceTimersByTimeAsync(30_000);
    await failed;
  });

  test('does not hold up later requests with an endless token refresh', async () => {
    let refreshes = 0;
    const { api, read } = setup(async (url, init) => {
      if (String(url).endsWith('auth/refresh')) {
        refreshes += 1;
        return refreshes === 1 ? never() : response(200, renewed);
      }
      return new Headers(init?.headers).get('authorization') === 'Bearer new' ? response(200, { ok: true }) : response(401, {});
    });
    const failed = expect(api.request('api/Diary')).rejects.toMatchObject(isLost);
    await jest.advanceTimersByTimeAsync(30_000);
    await failed;
    await expect(read()).resolves.toEqual(expired);
    await expect(api.request('api/Diary')).resolves.toEqual({ ok: true });
  });

  test('is not asked again when a late refusal arrives', async () => {
    let answer!: (value: Response) => void;
    const transport = jest.fn((..._args: Parameters<typeof fetch>) => new Promise<Response>((resolve) => { answer = resolve; }));
    const failed = expect(setup(transport).api.request('api/LogFood', { method: 'POST' })).rejects.toMatchObject(isLost);
    await jest.advanceTimersByTimeAsync(30_000);
    await failed;
    answer(response(401, {}));
    await jest.advanceTimersByTimeAsync(0);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  test('one request giving up does not stop the token refresh others wait for', async () => {
    const { api } = setup(async (url, init) => {
      if (String(url).endsWith('auth/refresh')) {
        return new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('stopped')));
          setTimeout(() => resolve(response(200, renewed)), 10_000);
        });
      }
      return new Headers(init?.headers).get('authorization') === 'Bearer new' ? response(200, { ok: true }) : response(401, {});
    });
    const hasty = expect(api.request('api/Diary', { timeoutMs: 5_000 })).rejects.toMatchObject(isLost);
    const patient = api.request('api/Today');
    await jest.advanceTimersByTimeAsync(10_000);
    await hasty;
    await expect(patient).resolves.toEqual({ ok: true });
  });

  test("still stops when the caller's own signal does", async () => {
    const transport = jest.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('stopped')));
    }));
    const { api } = setup(transport as typeof fetch);
    const stop = new AbortController();
    const failed = expect(api.request('api/Diary', { signal: stop.signal })).rejects.toThrow('stopped');
    await jest.advanceTimersByTimeAsync(10);
    stop.abort();
    await failed;
    await expect(api.request('api/Diary', { signal: stop.signal })).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('leaves no timer behind once answered', async () => {
    await setup(async () => response(200, {})).api.request('api/Diary');
    expect(jest.getTimerCount()).toBe(0);
  });

  test('the deletion of an account may take a minute, and its late answer still counts', async () => {
    let current = true;
    const { api, clear } = setup(() => new Promise((resolve) => { setTimeout(() => resolve(response(200, {})), 59_000); }));
    const account = createAccountApi(bindApiToSession(api, () => current), {
      read: async () => expired, write: jest.fn(), replace: jest.fn(), clear,
    });
    const deleted = account.deleteAccount();
    await jest.advanceTimersByTimeAsync(1_000);
    current = false;
    await jest.advanceTimersByTimeAsync(58_000);
    await expect(deleted).resolves.toBeUndefined();
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

test.each<[string, (api: ApiClient) => Promise<unknown>, number]>([
  ['meal plans', (api) => createRecipeApi(api).plan('2026-12-28'), 120_000],
  ['recipes', (api) => createRecipeApi(api).generate([1], 'lunch', '2026-12-28'), 120_000],
  ['photo recognition', (api) => createRecipeApi(api).recognize('https://test.invalid/1.jpg'), 120_000],
])('waits longer for %s', async (_, call, timeoutMs) => {
  const request = jest.fn().mockResolvedValue({});
  await call({ request });
  expect(request).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ timeoutMs }));
});
