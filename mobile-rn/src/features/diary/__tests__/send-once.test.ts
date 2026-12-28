import { act, renderHook } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { ApiError } from '../../../lib/api-client';
import { UnknownOutcomeError } from '../confirm-save';
import { useSendOnce } from '../send-once';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const lost = () => new TypeError('Network request failed');
const reused = () => new ApiError(409, 'Already used', 'common.errors.requestIdReused');
const send = jest.fn();
const sentIds = () => send.mock.calls.map(([id]) => id);

function setup() {
  const { result } = renderHook(() => useSendOnce());
  return {
    add: (body: object = { name: 'Rice' }) => act(() => result.current.sendOnce(body, send).catch((error: unknown) => error)),
    forget: () => result.current.forget(),
    both: () => act(() => Promise.all([1, 2].map(() => result.current.sendOnce({ name: 'Rice' }, send)))),
  };
}

beforeEach(() => {
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  send.mockReset().mockResolvedValue('saved');
});

test.each([
  ['no reply', lost()], ['a gateway error', new ApiError(504, 'Gateway timeout')], ['an unread day', new UnknownOutcomeError()],
])('sends the same id again after %s, and a new id after success', async (_name, error) => {
  const { add } = setup();
  send.mockRejectedValueOnce(error);
  expect(await add()).toBe(error);
  expect(await add()).toBe('saved');
  await add();
  expect(send.mock.calls).toEqual([['request-1', false], ['request-1', true], ['request-2', false]]);
});

test('takes changed content as a new request, also when it is changed back after sending', async () => {
  const { add } = setup();
  send.mockRejectedValue(lost());
  await add();
  await add({ name: 'Brown rice' });
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-2', 'request-3']);
});

test('takes a new id after a refusal, but keeps it when only the repeat was refused', async () => {
  const { add } = setup();
  send.mockRejectedValueOnce(new ApiError(400, 'No'));
  await add();
  send.mockRejectedValueOnce(lost());
  await add();
  send.mockRejectedValueOnce(new ApiError(401, 'Sign in'));
  await add();
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-2', 'request-2', 'request-2']);
});

test('is not sure when the server fails on a repeat, because the first try may have arrived', async () => {
  const { add } = setup();
  send.mockRejectedValueOnce(lost());
  await add();
  send.mockRejectedValueOnce(new ApiError(500, 'Internal server error'));
  expect(await add()).toBeInstanceOf(UnknownOutcomeError);
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-1', 'request-1']);
});

test('gives the refusal of a first try as it is: the server stored nothing', async () => {
  const { add } = setup();
  const failed = new ApiError(500, 'Internal server error');
  send.mockRejectedValueOnce(failed);
  expect(await add()).toBe(failed);
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-2']);
});

test('never sends an id again that the server knows from something else', async () => {
  const { add } = setup();
  send.mockRejectedValueOnce(lost());
  await add();
  send.mockRejectedValueOnce(reused());
  await add();
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-1', 'request-2']);
});

test('a repeat is what was sent first, also when the caller would send it differently by now', async () => {
  const { result } = renderHook(() => useSendOnce());
  const later = jest.fn();
  send.mockRejectedValueOnce(lost());
  await act(() => result.current.sendOnce({ minutes: 30 }, send).catch(() => undefined));
  await act(() => result.current.sendOnce({ minutes: 30 }, later));
  expect(sentIds()).toEqual(['request-1', 'request-1']);
  expect(later).not.toHaveBeenCalled();
});

test('sends once for a double tap', async () => {
  const { both } = setup();
  expect(await both()).toEqual(['saved', 'saved']);
  expect(send).toHaveBeenCalledTimes(1);
});

describe('the answer to a repeat, which is the one of the first time', () => {
  const current = jest.fn();
  const add = async (result: { current: ReturnType<typeof useSendOnce> }) =>
    act(() => result.current.sendOnce({ name: 'Rice' }, send, current).catch((error: unknown) => error));
  async function lose() {
    const { result } = renderHook(() => useSendOnce());
    send.mockRejectedValueOnce(lost());
    await add(result);
    expect(current).not.toHaveBeenCalled();
    return result;
  }
  beforeEach(() => { current.mockReset(); });

  test('is replaced by how the thing is now', async () => {
    const result = await lose();
    current.mockResolvedValue('changed since');
    expect(await add(result)).toBe('changed since');
    expect(current).toHaveBeenCalledWith('saved');
    expect(sentIds()).toEqual(['request-1', 'request-1']);
  });

  test('stays unknown when the server fails while looking, because the thing is stored', async () => {
    const result = await lose();
    current.mockRejectedValueOnce(new ApiError(500, 'Internal server error')).mockResolvedValue('still there');
    expect(await add(result)).toBeInstanceOf(UnknownOutcomeError);
    expect(await add(result)).toBe('still there');
    expect(sentIds()).toEqual(['request-1', 'request-1', 'request-1']);
  });

  test('leads to a new request when the thing was removed since', async () => {
    const result = await lose();
    current.mockResolvedValue(undefined);
    expect(await add(result)).toBe('saved');
    expect(sentIds()).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test('is no success while nobody can look', async () => {
    const result = await lose();
    current.mockRejectedValueOnce(lost()).mockResolvedValue('still there');
    expect(await add(result)).toBeInstanceOf(TypeError);
    expect(await add(result)).toBe('still there');
    expect(sentIds()).toEqual(['request-1', 'request-1', 'request-1']);
  });
});

test('takes a new id once the caller knows that the earlier one arrived', async () => {
  const { add, forget } = setup();
  send.mockRejectedValueOnce(lost());
  await add();
  forget();
  await add();
  expect(sentIds()).toEqual(['request-1', 'request-2']);
});
