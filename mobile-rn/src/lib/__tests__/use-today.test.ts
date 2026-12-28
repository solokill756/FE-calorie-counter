import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useTodayKey } from '../use-today';

beforeEach(() => { jest.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59) }); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

function watchAppState() {
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
  return { remove, change: (state: 'active' | 'background') => act(() => { listen.mock.calls.at(-1)![1](state); }) };
}

it('moves to the next day at midnight, night after night', () => {
  watchAppState();
  const { result } = renderHook(() => useTodayKey());
  expect(result.current).toBe('2026-12-31');
  act(() => { jest.advanceTimersByTime(60_000); });
  expect(result.current).toBe('2027-01-01');
  act(() => { jest.advanceTimersByTime(24 * 60 * 60_000); });
  expect(result.current).toBe('2027-01-02');
  expect(jest.getTimerCount()).toBe(1);
});

it('catches up when the app comes back to the foreground', () => {
  const app = watchAppState();
  const { result } = renderHook(() => useTodayKey());
  // Timers do not run while the phone sleeps.
  jest.setSystemTime(new Date(2027, 0, 3, 8));
  app.change('background');
  expect(result.current).toBe('2026-12-31');
  app.change('active');
  expect(result.current).toBe('2027-01-03');
  expect(jest.getTimerCount()).toBe(1);
});

it('is not a day late when midnight passes before the timer is set', () => {
  watchAppState();
  let rendered = false;
  const { result } = renderHook(() => {
    const today = useTodayKey();
    if (!rendered) jest.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));
    rendered = true;
    return today;
  });
  act(() => { jest.advanceTimersByTime(1); });
  expect(result.current).toBe('2027-01-01');
  expect(jest.getTimerCount()).toBe(1);
});

it('leaves no timer and no listener behind', () => {
  const app = watchAppState();
  renderHook(() => useTodayKey()).unmount();
  expect(jest.getTimerCount()).toBe(0);
  expect(app.remove).toHaveBeenCalled();
});
