import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { localDateKey } from '../../../lib/local-date';
import { createDiaryApi, refreshDiaryViews } from '../api';

test('preserves selected local day instead of slicing the UTC timestamp', () => {
  expect(localDateKey(new Date(2026, 10, 21, 0, 5))).toBe('2026-11-21');
  expect(localDateKey(new Date(2026, 10, 21, 23, 55))).toBe('2026-11-21');
});

test('records the selected food portion and invalidates the affected views after saving', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(['diary', '2026-11-21'], { totalCalories: 0 });
  queryClient.setQueryData(['dashboard', '2026-11-21'], { calories: { consumed: 0 } });
  queryClient.setQueryData(['advice', 1, '2026-11-21', 'vi'], { id: 3 });
  queryClient.setQueryData(['progress', 'trends', '2026-11-21'], { days: [] });
  queryClient.setQueryData(['meal-suggestion', 1, '2026-11-21', 'lunch', 'vi'], { meal: 'lunch' });
  const request = jest.fn().mockResolvedValue(undefined);
  const api = createDiaryApi({ request });

  await api.logFood({
    foodId: 27,
    meal: 'lunch',
    quantity: 1.5,
    servingSize: 30,
    date: new Date(2026, 10, 21, 12, 0),
  });
  await refreshDiaryViews(queryClient, '2026-11-21');

  expect(request).toHaveBeenCalledWith('api/LogFood', {
    method: 'POST',
    body: {
      foodId: 27,
      meal: 'lunch',
      type: 'regular',
      numberOfServings: 1.5,
      servingSize: 30,
      loggedOn: '2026-11-21',
      LoggedAt: new Date(2026, 10, 21, 12, 0).toISOString(),
    },
  });
  expect(queryClient.getQueryState(['diary', '2026-11-21'])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(['dashboard', '2026-11-21'])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(['advice', 1, '2026-11-21', 'vi'])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(['progress', 'trends', '2026-11-21'])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(['meal-suggestion', 1, '2026-11-21', 'lunch', 'vi'])?.isInvalidated).toBe(true);
});

test.each([['advice'], ['meal-suggestion']])('confirms a saved food while %s on screen still refreshes', async (name) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const queryKey = [name, 1, '2026-11-21', 'vi'];
  let completeAdvice!: (value: string) => void;
  const pendingAdvice = new Promise<string>((resolve) => { completeAdvice = resolve; });
  const queryFn = jest.fn(() => pendingAdvice);
  queryClient.setQueryData(queryKey, 'Previous advice');
  const advice = new QueryObserver(queryClient, { queryKey, queryFn, staleTime: Infinity });
  const unsubscribe = advice.subscribe(() => {});

  const save = refreshDiaryViews(queryClient, '2026-11-21');

  try {
    // Let the save's queued promise continuations finish while the advice remains pending.
    const confirmed = await Promise.race([
      save.then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 0)),
    ]);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(advice.getCurrentResult().isFetching).toBe(true);
    expect(confirmed).toBe(true);
  } finally {
    completeAdvice('Updated advice');
    await save;
    unsubscribe();
    queryClient.clear();
  }
});

test('writes notes using the selected day key', async () => {
  const request = jest.fn();
  const api = createDiaryApi({ request });
  const date = new Date(2026, 10, 21, 22, 0);
  await api.updateNote(date, 'A note');
  expect(request.mock.calls).toEqual([
    ['api/Diary/note', { method: 'PUT', body: { date: '2026-11-21', note: 'A note' } }],
  ]);
});

test('sends nutrient bounds with the food search and page', async () => {
  const request = jest.fn().mockResolvedValue({ items: [] });
  const api = createDiaryApi({ request });
  await api.searchFoods('oats', 2, { proteinG: { min: 20 }, sugarsG: { max: 0 } });
  expect(request).toHaveBeenCalledWith('api/Food', {
    query: {
      search: 'oats', includeAll: true, page: 2, pageSize: 20,
      nutrientFilters: '{"proteinG":{"min":20},"sugarsG":{"max":0}}',
    },
  });
});
