import type { ApiClient, RequestOptions } from '../../../lib/api-client';
import { createAdviceApi } from '../api';

function setup(answer: unknown = undefined) {
  const request = jest.fn((_path: string, _options?: RequestOptions) => Promise.resolve(answer));
  return { request, advice: createAdviceApi({ request } as unknown as ApiClient) };
}

it("reads today's advice in the chosen language", async () => {
  const view = { id: 4, origin: 'fixed' };
  const { request, advice } = setup(view);
  await expect(advice.today('ja')).resolves.toBe(view);
  expect(request).toHaveBeenCalledWith('api/advice/today', { query: { language: 'ja' } });
});

it('asks for new advice with a POST', async () => {
  const view = { id: 5, origin: 'ai' };
  const { request, advice } = setup(view);
  await expect(advice.generate('vi')).resolves.toBe(view);
  expect(request).toHaveBeenCalledWith('api/advice/today', {
    method: 'POST', query: { language: 'vi' }, signal: expect.any(AbortSignal),
  });
});

it('sends feedback for one piece of advice', async () => {
  const { request, advice } = setup({ ok: true });
  await advice.feedback(12, 'not_for_me');
  expect(request).toHaveBeenCalledWith('api/advice/12/feedback', { method: 'POST', body: { value: 'not_for_me' } });
});

it.each([true, false])('saves the choice %s', async (allowed) => {
  const { request, advice } = setup({ ok: true });
  await advice.setConsent(allowed);
  expect(request).toHaveBeenCalledWith('api/advice/consent', {
    method: 'PUT', body: { allowed }, signal: expect.any(AbortSignal),
  });
});

describe('waiting for an answer', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('gives up on saving the choice after 15 seconds, also when the request does not stop', async () => {
    const request = jest.fn((_path: string, _options?: RequestOptions) => new Promise(() => undefined));
    const failed = expect(createAdviceApi({ request } as unknown as ApiClient).setConsent(false)).rejects.toThrow();
    const signal = request.mock.calls[0][1]?.signal;
    jest.advanceTimersByTime(14_999);
    expect(signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(signal?.aborted).toBe(true);
    await failed;
  });

  it('stops asking for new advice after 25 seconds', async () => {
    const request = jest.fn((_path: string, options?: RequestOptions) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const result = createAdviceApi({ request } as unknown as ApiClient).generate('en');
    const failed = expect(result).rejects.toThrow('aborted');
    const signal = request.mock.calls[0][1]?.signal;
    jest.advanceTimersByTime(24_999);
    expect(signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(signal?.aborted).toBe(true);
    await failed;
  });

  it('leaves no timer behind once answered', async () => {
    await setup({}).advice.generate('en');
    await setup({}).advice.setConsent(true);
    expect(jest.getTimerCount()).toBe(0);
  });
});
