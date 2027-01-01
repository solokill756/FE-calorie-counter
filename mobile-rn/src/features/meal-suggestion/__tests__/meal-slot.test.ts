import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { mealSlotAt, useMealSlot } from '../meal-slot';

beforeEach(() => { jest.useFakeTimers({ now: new Date(2026, 11, 27, 14, 59) }); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

function watchAppState() {
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
  return { remove, change: (state: 'active' | 'background') => act(() => { listen.mock.calls.at(-1)![1](state); }) };
}

test.each([[3, 59, 'night'], [4, 0, 'breakfast'], [9, 59, 'breakfast'], [10, 0, 'lunch'], [14, 59, 'lunch'],
  [15, 0, 'dinner'], [21, 59, 'dinner'], [22, 0, 'night'], [0, 0, 'night']])('at %i:%i it is %s', (hour, minute, slot) => {
  expect(mealSlotAt(new Date(2026, 11, 27, hour, minute))).toBe(slot);
});

test('moves on five seconds after the hour, while the app stays open', () => {
  watchAppState();
  const { result } = renderHook(() => useMealSlot());
  expect(result.current).toBe('lunch');
  act(() => { jest.advanceTimersByTime(60_000); });
  expect(result.current).toBe('lunch');
  act(() => { jest.advanceTimersByTime(5_000); });
  expect(result.current).toBe('dinner');
  act(() => { jest.advanceTimersByTime(7 * 3_600_000); });
  expect(result.current).toBe('night');
  expect(jest.getTimerCount()).toBe(1);
});

test('goes from the night to breakfast of the next day', () => {
  watchAppState();
  jest.setSystemTime(new Date(2026, 11, 31, 23, 0));
  const { result } = renderHook(() => useMealSlot());
  expect(result.current).toBe('night');
  act(() => { jest.advanceTimersByTime(5 * 3_600_000 + 5_000); });
  expect(result.current).toBe('breakfast');
  expect(jest.getTimerCount()).toBe(1);
});

test('catches up when the app comes back to the foreground', () => {
  const app = watchAppState();
  const { result } = renderHook(() => useMealSlot());
  // Timers do not run while the phone sleeps.
  jest.setSystemTime(new Date(2026, 11, 27, 15, 30));
  app.change('background');
  expect(result.current).toBe('lunch');
  app.change('active');
  expect(result.current).toBe('dinner');
  expect(jest.getTimerCount()).toBe(1);
});

test('is not a meal late when the hour passes before the timer is set', () => {
  watchAppState();
  let rendered = false;
  const { result } = renderHook(() => {
    const slot = useMealSlot();
    if (!rendered) jest.setSystemTime(new Date(2026, 11, 27, 15, 0, 1));
    rendered = true;
    return slot;
  });
  expect(result.current).toBe('dinner');
  expect(jest.getTimerCount()).toBe(1);
});

test('leaves no timer and no listener behind', () => {
  const app = watchAppState();
  renderHook(() => useMealSlot()).unmount();
  expect(jest.getTimerCount()).toBe(0);
  expect(app.remove).toHaveBeenCalled();
});
