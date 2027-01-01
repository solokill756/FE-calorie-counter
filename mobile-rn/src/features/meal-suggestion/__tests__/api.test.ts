import type { ApiClient, RequestOptions } from '../../../lib/api-client';
import { createSuggestionApi } from '../api';

test('calls the three addresses of the server', async () => {
  const request = jest.fn((_path: string, _options?: RequestOptions) => Promise.resolve({}));
  const suggestion = createSuggestionApi({ request } as unknown as ApiClient);

  await suggestion.get('ja');
  await suggestion.select(5, 'b');
  await suggestion.eat(5, 'b', 'r-1');

  expect(request.mock.calls).toEqual([
    ['api/MealSuggestion', { query: { language: 'ja' } }],
    ['api/MealSuggestion/5/select', { method: 'POST', body: { key: 'b' } }],
    ['api/MealSuggestion/5/eat', { method: 'POST', body: { key: 'b', requestId: 'r-1' } }],
  ]);
});
