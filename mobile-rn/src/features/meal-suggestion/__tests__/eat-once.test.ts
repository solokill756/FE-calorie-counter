import { randomUUID } from 'expo-crypto';
import { ApiError, type RequestOptions } from '../../../lib/api-client';
import { UnknownOutcomeError } from '../../diary/confirm-save';
import { forgetRequests, runningRequests, sentRequests } from '../../diary/request-ids';
import { eatOnce } from '../eat-once';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const dateKey = '2027-01-01';
/** The day of the entries, as the server says it. Not the one of the suggestion, so that a mix-up is seen. */
const loggedOn = '2027-01-02';
const lost = new TypeError('Network request failed');
const answer = { ids: [8, 9], dateKey: loggedOn };
const day = (...ids: number[]) => ({ mealGroups: [{ mealType: 'Lunch', logs: ids.map((id) => ({ id })) }] });

/** What the server does with each `eat`, in order; without one it answers. */
const eat = jest.fn<Promise<unknown>, [requestId: string]>();
const getDay = jest.fn<Promise<unknown>, []>();
const request = jest.fn((path: string, options?: RequestOptions) => (path.startsWith('api/Diary/')
  ? getDay() : eat((options?.body as { requestId: string }).requestId))) as jest.Mock;

const tap = (key = 'a') => eatOnce({ api: { request }, account: 1, view: { id: 5, dateKey, meal: 'lunch' }, key });
const sent = () => eat.mock.calls.map(([requestId]) => requestId);

/** A reply that comes only when the test says so. */
function later() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const settle = () => new Promise((done) => setImmediate(done));

beforeEach(() => {
  let made = 0;
  jest.mocked(randomUUID).mockReset().mockImplementation(() => `request-${made += 1}`);
  eat.mockReset().mockResolvedValue(answer);
  getDay.mockReset().mockResolvedValue(day(8, 9));
  request.mockClear();
  forgetRequests();
});

test('sends one request for a double tap', async () => {
  await expect(Promise.all([tap(), tap()])).resolves.toEqual(['added', 'added']);
  expect(eat).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith('api/MealSuggestion/5/eat',
    { method: 'POST', body: { key: 'a', requestId: 'request-1' } });
});

test('tries again with the same id after a lost reply', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  getDay.mockResolvedValue(day(8));
  await expect(tap()).resolves.toBe('there');
  expect(sent()).toEqual(['request-1', 'request-1']);
});

test('takes a 503 as unknown, not as a no', async () => {
  eat.mockRejectedValueOnce(new ApiError(503, 'Bad gateway'));
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await tap();
  expect(sent()).toEqual(['request-1', 'request-1']);
});

test('takes a new id after a refusal', async () => {
  const refusal = new ApiError(409, 'No');
  eat.mockRejectedValueOnce(refusal);
  await expect(tap()).rejects.toBe(refusal);
  await expect(tap()).resolves.toBe('added');
  expect(sent()).toEqual(['request-1', 'request-2']);
});

test('keeps the id when a repeat is refused, as the first try may have arrived', async () => {
  eat.mockRejectedValueOnce(lost).mockRejectedValueOnce(new ApiError(409, 'No'));
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await tap();
  expect(sent()).toEqual(['request-1', 'request-1', 'request-1']);
});

test('takes a new id when the server knows the id from something else', async () => {
  const reused = new ApiError(409, 'Used', 'common.errors.requestIdReused');
  eat.mockRejectedValueOnce(lost).mockRejectedValueOnce(reused);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await expect(tap()).rejects.toBe(reused);
  await tap();
  expect(sent()).toEqual(['request-1', 'request-1', 'request-2']);
});

test('logs it again when all of it was removed since', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  getDay.mockResolvedValue(day(3));
  await expect(tap()).resolves.toBe('added');
  expect(sent()).toEqual(['request-1', 'request-1', 'request-2']);
  expect(sentRequests.size).toBe(0);
});

test('repeats with the second id when the reply to the second send is lost', async () => {
  eat.mockRejectedValueOnce(lost).mockResolvedValueOnce(answer).mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  getDay.mockResolvedValueOnce(day());
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await expect(tap()).resolves.toBe('there');
  expect(sent()).toEqual(['request-1', 'request-1', 'request-2', 'request-2']);
});

test('keeps the id when the day cannot be read after a repeat', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  getDay.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await expect(tap()).resolves.toBe('there');
  expect(sent()).toEqual(['request-1', 'request-1', 'request-1']);
});

test('looks for its entries on the day that the server gives', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  await tap();
  const paths = request.mock.calls.map(([path]) => path as string);
  expect(paths.filter((path) => path.startsWith('api/Diary/'))).toEqual([`api/Diary/${loggedOn}`]);
});

test('does not count an entry that is under another meal now', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  getDay.mockResolvedValue({ mealGroups: [{ mealType: 'Dinner', logs: [{ id: 8 }, { id: 9 }] }] });
  await expect(tap()).resolves.toBe('added');
  expect(sent()).toEqual(['request-1', 'request-1', 'request-2']);
});

test('another meal is another request', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap('a')).rejects.toBeInstanceOf(UnknownOutcomeError);
  await tap('b');
  expect(sent()).toEqual(['request-1', 'request-2']);
});

test('a finished meal gets a new id the next time', async () => {
  await tap();
  await tap();
  expect(sent()).toEqual(['request-1', 'request-2']);
});

test('no longer counts a call as running after it succeeded or failed', async () => {
  await tap();
  expect(runningRequests.size).toBe(0);
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  expect(runningRequests.size).toBe(0);
});

test.each([
  ['a lost reply', (reply: ReturnType<typeof later>) => reply.reject(lost)],
  ['an answer', (reply: ReturnType<typeof later>) => reply.resolve(answer)],
])('does not bring its id back when %s comes after a sign-out', async (_name, end) => {
  const reply = later();
  eat.mockReturnValueOnce(reply.promise);
  const old = tap().catch(() => undefined);
  forgetRequests();
  end(reply);
  await old;
  expect(sentRequests.size).toBe(0);
  expect(runningRequests.size).toBe(0);
});

test('does not send a second time after a sign-out', async () => {
  eat.mockRejectedValueOnce(lost);
  await expect(tap()).rejects.toBeInstanceOf(UnknownOutcomeError);
  const read = later();
  getDay.mockReturnValueOnce(read.promise);
  const old = tap();
  await settle();
  forgetRequests();
  read.resolve(day());
  await expect(old).rejects.toBeInstanceOf(UnknownOutcomeError);
  expect(sent()).toEqual(['request-1', 'request-1']);
  expect(sentRequests.size).toBe(0);
});

test.each([
  ['succeeds', (reply: ReturnType<typeof later>) => reply.resolve(answer)],
  ['is refused', (reply: ReturnType<typeof later>) => reply.reject(new ApiError(401, 'Session changed'))],
])('leaves the request made after a sign-out alone when the old one %s', async (_name, end) => {
  const first = later();
  const second = later();
  eat.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const old = tap().catch(() => undefined);
  forgetRequests();
  const next = tap().catch((error: unknown) => error);
  end(first);
  await old;
  expect(runningRequests.size).toBe(1);
  second.reject(lost);
  await expect(next).resolves.toBeInstanceOf(UnknownOutcomeError);
  await tap();
  expect(sent()).toEqual(['request-1', 'request-2', 'request-2']);
});
