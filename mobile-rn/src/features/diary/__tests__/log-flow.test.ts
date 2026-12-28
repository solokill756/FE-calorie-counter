import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { localDateKey } from '../../../lib/local-date';
import { createDiaryApi, logFoodAndRefresh } from '../api';

test('preserves selected local day instead of slicing the UTC timestamp', () => {
  expect(localDateKey(new Date(2026, 10, 21, 0, 5))).toBe('2026-11-21');
  expect(localDateKey(new Date(2026, 10, 21, 23, 55))).toBe('2026-11-21');
});

test('records the selected food portion and invalidates the affected views after saving', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(['diary', '2026-11-21'], { totalCalories: 0 });
  queryClient.setQueryData(['dashboard', '2026-11-21'], { calories: { consumed: 0 } });
  queryClient.setQueryData(['suggestion', '2026-11-21'], { message: 'Previous suggestion' });
  queryClient.setQueryData(['progress', 'trends', '2026-11-21'], { days: [] });
  const request = jest.fn().mockResolvedValue(undefined);
  const api = createDiaryApi({ request });

  await logFoodAndRefresh(api, queryClient, {
    foodId: 27,
    meal: 'lunch',
    quantity: 1.5,
    servingSize: 30,
    date: new Date(2026, 10, 21, 12, 0),
  });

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
  expect(queryClient.getQueryState(['suggestion', '2026-11-21'])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(['progress', 'trends', '2026-11-21'])?.isInvalidated).toBe(true);
});

test('confirms a saved food while the active dashboard suggestion still refreshes', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const queryKey = ['suggestion', '2026-11-21'];
  let completeSuggestion!: (value: string) => void;
  const pendingSuggestion = new Promise<string>((resolve) => { completeSuggestion = resolve; });
  const queryFn = jest.fn(() => pendingSuggestion);
  queryClient.setQueryData(queryKey, 'Previous suggestion');
  const suggestion = new QueryObserver(queryClient, { queryKey, queryFn, staleTime: Infinity });
  const unsubscribe = suggestion.subscribe(() => {});
  const api = createDiaryApi({ request: jest.fn().mockResolvedValue(undefined) });

  const save = logFoodAndRefresh(api, queryClient, {
    foodId: 27,
    meal: 'lunch',
    quantity: 1,
    servingSize: 100,
    date: new Date(2026, 10, 21, 12, 0),
  });

  try {
    // Let the save's queued promise continuations finish while the suggestion remains pending.
    const confirmed = await Promise.race([
      save.then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 0)),
    ]);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(suggestion.getCurrentResult().isFetching).toBe(true);
    expect(confirmed).toBe(true);
  } finally {
    completeSuggestion('Updated suggestion');
    await save;
    unsubscribe();
    queryClient.clear();
  }
});

test('writes notes and completion using the selected day key', async () => {
  const request = jest.fn();
  const api = createDiaryApi({ request });
  const date = new Date(2026, 10, 21, 22, 0);
  await api.updateNote(date, 'A note');
  await api.complete(date);
  expect(request.mock.calls).toEqual([
    ['api/Diary/note', { method: 'PUT', body: { date: '2026-11-21', note: 'A note' } }],
    ['api/Diary/status', { method: 'POST', body: { date: '2026-11-21', isCompleted: true } }],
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
