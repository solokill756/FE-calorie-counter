import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../lib/api-client';
import { confirmSave, UnknownOutcomeError } from '../confirm-save';

const day = '2026-12-27';
const lost = new TypeError('Network request failed');
const request = jest.fn();
const check = (error: Error, arrived: () => boolean | undefined = () => true) => confirmSave({
  api: { request }, day, save: () => Promise.reject(error), arrived,
});

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ note: 'x' });
});
afterEach(() => jest.useRealTimers());

test('does not read the day after a normal save', async () => {
  await confirmSave({ api: { request }, day, save: async () => 1, arrived: () => false });
  expect(request).not.toHaveBeenCalled();
});

test.each([502, 503, 504])('reads the day again after a %s, which a gateway may send for a save that was made', async (status) => {
  const error = new ApiError(status, 'Bad gateway');
  await expect(check(error)).resolves.toBeUndefined();
  await expect(check(error, () => false)).rejects.toBe(error);
  expect(request).toHaveBeenCalledTimes(2);
});

test.each([400, 401, 404, 409, 500])('takes a %s as the final answer', async (status) => {
  const error = new ApiError(status, 'No');
  await expect(check(error)).rejects.toBe(error);
  expect(request).not.toHaveBeenCalled();
});

test('stops waiting for the day after ten seconds', async () => {
  jest.useFakeTimers();
  request.mockReturnValue(new Promise(() => undefined));
  const outcome = check(lost).then(() => 'saved', (error: unknown) => error);
  const settled = jest.fn();
  void outcome.then(settled);
  await jest.advanceTimersByTimeAsync(9_900);
  expect(settled).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(200);
  expect(settled).toHaveBeenCalledWith(expect.any(UnknownOutcomeError));
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
});

test('leaves the day of the next person alone when the account changed before the day was read', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  client.setQueryData(['diary', day], { note: 'next person' });
  request.mockRejectedValue(new ApiError(401, 'Session changed. Please sign in again.'));
  await expect(check(lost)).rejects.toBeInstanceOf(UnknownOutcomeError);
  expect(client.getQueryState(['diary', day])).toMatchObject({ status: 'success', error: null, data: { note: 'next person' } });
});
