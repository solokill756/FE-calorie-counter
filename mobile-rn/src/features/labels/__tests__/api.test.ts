import { ApiError } from '../../../lib/api-client';
import { createLabelApi } from '../api';
import { labelCopy, labelErrorText } from '../copy';
import type { SaveLabelInput } from '../types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const request = jest.fn();
const api = createLabelApi({ request });
const input = { nameJa: 'おにぎり', barcode: null, source: 'manual' } as SaveLabelInput;

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ foodId: 9 });
});

test('sends the photos to be read, and can be stopped', async () => {
  const append = jest.spyOn(FormData.prototype, 'append').mockImplementation(() => undefined);
  const { signal } = new AbortController();
  const photos = ['a', 'b'].map((name) => ({ uri: `file:///${name}.jpg`, name: 'label.jpg', type: 'image/jpeg' }));
  await api.read(photos, signal);
  expect(append.mock.calls).toEqual([['files', photos[0]], ['files', photos[1]]]);
  expect(request).toHaveBeenCalledWith('api/food-labels/read',
    expect.objectContaining({ method: 'POST', body: expect.any(FormData), signal }));
  append.mockRestore();
});

test('creates with the request id', async () => {
  await api.create(input, 'request-1');
  expect(request).toHaveBeenCalledWith('api/food-labels', { method: 'POST', body: { ...input, requestId: 'request-1' } });
});

test('updates without a request id', async () => {
  await api.update(9, input);
  expect(request.mock.calls).toEqual([['api/food-labels/9', { method: 'PUT', body: input }]]);
});

test('finds no label for a barcode nobody saved, and passes other errors on', async () => {
  request.mockRejectedValueOnce(new ApiError(404, 'Not found'));
  await expect(api.findByBarcode('4901234567894')).resolves.toBeNull();
  const failure = new ApiError(500, 'Internal server error');
  request.mockRejectedValueOnce(failure);
  await expect(api.findByBarcode('4901234567894')).rejects.toBe(failure);
  expect(request).toHaveBeenLastCalledWith('api/food-labels/barcode/4901234567894');
});

test('finds no label for a food that was typed in, and passes other errors on', async () => {
  await expect(api.findByFood(9)).resolves.toEqual({ foodId: 9 });
  expect(request.mock.calls).toEqual([['api/food-labels/9']]);
  request.mockRejectedValueOnce(new ApiError(404, 'Not found'));
  await expect(api.findByFood(9)).resolves.toBeNull();
  const failure = new ApiError(500, 'Internal server error');
  request.mockRejectedValueOnce(failure);
  await expect(api.findByFood(9)).rejects.toBe(failure);
});

test('saves the kind alone', async () => {
  const kind = { role: 'none', style: 'other', hasVegetables: false } as const;
  await api.setKind(9, kind);
  await api.setKind(9, null);
  expect(request.mock.calls).toEqual([kind, null].map((one) => ['api/food-labels/9/kind', {
    method: 'PUT', body: { kind: one }, timeoutMs: 10_000,
  }]));
});

const languages = ['vi', 'ja', 'en'] as const;

test.each(languages)('says in %s what went wrong with a reading', (language) => {
  const errors = [
    new ApiError(422, 'server text 422'),
    new ApiError(429, 'server text 429', 'foodLabels.errors.dailyLimit'),
    new ApiError(504, 'server text 504'),
    new ApiError(502, 'server text 502'),
    new TypeError('Network request failed'),
  ];
  const texts = errors.map((error) => labelErrorText(language, error, 'read'));
  expect(new Set(texts).size).toBe(errors.length);
  texts.forEach((text, index) => expect(text).not.toContain(errors[index].message));
});

function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return textsOf(value(2));
  return Object.values(value as object).flatMap(textsOf);
}

test.each(languages)('never calls a food safe in %s, and leaves no text empty', (language) => {
  for (const text of textsOf(labelCopy[language])) {
    expect(text.trim()).not.toBe('');
    expect(text).not.toMatch(/an toàn|yên tâm|安全|\bsafe\b/i);
  }
});
