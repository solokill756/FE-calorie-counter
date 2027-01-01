import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { AccessibilityInfo, BackHandler } from 'react-native';
import ScanLabel from '../../../app/labels';
import { ApiError } from '../../../lib/api-client';
import { uiCopy } from '../../../components/ui-copy';
import { todayCopy } from '../../diary/today-copy';
import { foodCopy } from '../../food/food-copy';
import { labelCopy, labelErrorText } from '../copy';
import { resetLanguageForTests, type LabelLanguage } from '../language';
import { forgetPhoto, pickLabelPhoto } from '../photos';
import type { LabelReading, LabelView, SaveLabelInput } from '../types';

type Options = { method?: string; body?: Record<string, unknown> & { requestId?: string }; signal?: AbortSignal };
const mockRequest = jest.fn();
let mockScan: ((code: { data: string; type: string }) => void) | undefined;
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('expo-camera', () => ({
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned?: typeof mockScan }) => { mockScan = onBarcodeScanned; return null; },
  useCameraPermissions: () => [{ granted: true, canAskAgain: true, status: 'granted' }, jest.fn(), jest.fn()],
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true },
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => ReactNode } }) => <>{options.headerLeft?.()}</> },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: null }) }));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockIds}` }));
jest.mock('../photos', () => ({ pickLabelPhoto: jest.fn(), forgetPhoto: jest.fn() }));

const reading: LabelReading = {
  nameJa: '鮭おにぎり', nameVi: 'Cơm nắm cá hồi', nameEn: 'Salmon rice ball', brand: '',
  basis: { kind: 'package', servingAmount: null, servingsPerPackage: null, packageAmount: 110, amountUnit: 'g' },
  nutrients: { calories: 180, proteinG: 5, fatG: 2, carbsG: 35, saltG: 1.1, sugarsG: null, fiberG: null, saturatedFatG: null },
  estimated: false, ingredientsJa: '塩飯、鮭、海苔（原材料の一部に大豆を含む）', ingredientsVi: 'Cơm muối, cá hồi, rong biển', ingredientsEn: '',
  allergens: [{ key: 'soy', evidence: '大豆', level: 'contains' }], ingredientsComplete: true,
};
const stored = (input: Partial<SaveLabelInput> = {}, owned = true): LabelView => ({
  ...reading, ingredientsConfirmed: true, barcode: null, source: 'ai', kind: null, ...input,
  foodId: 41, scannedAt: '2026-12-27T03:00:00.000Z', owned,
  portion: { servingSize: 1, servingUnit: 'package', servingsPerPackage: 1, amountPerServing: 110, amountUnit: 'g' },
  allergyChecks: [{
    label: 'Soy', status: 'contains', hits: reading.allergens, optionalOnLabels: false, cashewNote: false,
  }],
});
const code = '4901234567894';
let answers: { find: () => unknown; read: (options: Options) => unknown; create: (options: Options) => unknown; log: () => unknown; kind: () => unknown };

function sent(path: string, method: string) {
  return mockRequest.mock.calls.filter(([to, options]) => to === path && options?.method === method).map(([, options]) => options as Options);
}
const reads = () => sent('api/food-labels/read', 'POST');
const creates = () => sent('api/food-labels', 'POST');

let client: QueryClient;
/** As after Today has read a suggestion. */
const suggest = (state = 'meal') => client.setQueryData(['meal-suggestion', 1, '2026-12-28', 'lunch', 'vi'], { state });

async function open(language: LabelLanguage) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const shown = render(<QueryClientProvider client={client}><ScanLabel /></QueryClientProvider>);
  await act(async () => undefined);
  return shown;
}
const button = (name: string) => screen.getByRole('button', { name });
async function press(name: string) {
  await act(async () => { fireEvent.press(button(name)); });
}
async function readLabel(language: LabelLanguage) {
  const t = labelCopy[language];
  await press(t.code.without);
  await press(t.photos.take);
  await press(t.photos.read);
  await waitFor(() => expect(screen.getByRole('button', { name: t.matchesLabel })).toBeOnTheScreen());
}
async function confirm(language: LabelLanguage) {
  await act(async () => { fireEvent.press(screen.getByRole('radio', { name: labelCopy[language].yes })); });
  await press(labelCopy[language].matchesLabel);
}

let photo = 0;
beforeEach(() => {
  jest.clearAllMocks();
  mockScan = undefined;
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  });
  jest.mocked(useLocalSearchParams).mockReturnValue({ date: '2026-12-28', meal: 'lunch' });
  jest.mocked(pickLabelPhoto).mockImplementation(async () => ({ uri: `file:///cache/${++photo}.jpg`, name: 'label.jpg', type: 'image/jpeg' }));
  answers = {
    find: () => { throw new ApiError(404, 'none'); },
    read: () => reading,
    create: ({ body }) => { const { requestId, ...input } = body!; return stored(input as Partial<SaveLabelInput>); },
    log: () => ({ id: 5 }),
    kind: () => stored(),
  };
  mockRequest.mockImplementation(async (path: string, options: Options = {}) => {
    if (path.startsWith('api/food-labels/barcode/')) return answers.find();
    if (path === 'api/food-labels/read') return answers.read(options);
    if (path === 'api/food-labels') return answers.create(options);
    if (path.endsWith('/kind')) return answers.kind();
    if (path.startsWith('api/food-labels/')) return { ...stored(options.body as Partial<SaveLabelInput>), foodId: Number(path.split('/').pop()) };
    if (options.method === 'POST') return answers.log();
    return path.startsWith('api/Diary/') ? { totalCalories: 0 } : { items: [] };
  });
});

test.each(['vi', 'ja', 'en'] as const)('from the photo to the diary in %s', async (language) => {
  const t = labelCopy[language];
  await open(language);
  await readLabel(language);
  await confirm(language);
  expect(await screen.findByText(t.checkOriginal)).toBeOnTheScreen();
  expect(creates()[0].body).toMatchObject({ barcode: null, source: 'ai', ingredientsConfirmed: true, nutrients: { saltG: 1.1 } });
  await press(t.result.log);
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  const logged = mockRequest.mock.calls.filter(([path, options]) => options?.method === 'POST' && !path.startsWith('api/food-labels'));
  expect(logged).toHaveLength(1);
  expect(logged[0][1].body).toMatchObject({ foodId: 41 });
});

test('a code that is seen many times is looked up once, and a stored label opens without a reading', async () => {
  answers.find = () => stored({ barcode: code });
  await open('vi');
  await act(async () => { for (let i = 0; i < 5; i++) mockScan?.({ data: code, type: 'ean13' }); });
  expect(await screen.findByText(labelCopy.vi.checkOriginal)).toBeOnTheScreen();
  expect(mockRequest.mock.calls.filter(([path]) => path === `api/food-labels/barcode/${code}`)).toHaveLength(1);
  expect(reads()).toHaveLength(0);
});

test('an unknown code asks for photos and is saved with the label', async () => {
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  expect(await screen.findByText(labelCopy.vi.photos.newCode)).toBeOnTheScreen();
  await press(labelCopy.vi.photos.take);
  await press(labelCopy.vi.photos.read);
  await screen.findByRole('button', { name: labelCopy.vi.matchesLabel });
  await confirm('vi');
  await waitFor(() => expect(creates()).toHaveLength(1));
  expect(creates()[0].body).toMatchObject({ barcode: code });
});

test('a code whose lookup failed is kept when the person goes on to the photos', async () => {
  answers.find = () => { throw new TypeError('Network request failed'); };
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await screen.findByRole('button', { name: labelCopy.vi.code.another });
  await readLabel('vi');
  await confirm('vi');
  await waitFor(() => expect(creates()).toHaveLength(1));
  expect(creates()[0].body).toMatchObject({ barcode: code });
});

test('a lookup that answers after the person went on does not take them back', async () => {
  let answer: (view: LabelView) => void = () => undefined;
  answers.find = () => new Promise((resolve) => { answer = resolve; });
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await press(labelCopy.vi.code.without);
  await act(async () => { answer(stored({ barcode: code })); });
  expect(button(labelCopy.vi.photos.take)).toBeOnTheScreen();
});

test('a failed reading keeps the photo, and leaving stops a running one', async () => {
  answers.read = () => { throw new TypeError('Network request failed'); };
  const { unmount } = await open('vi');
  await press(labelCopy.vi.code.without);
  await press(labelCopy.vi.photos.take);
  await press(labelCopy.vi.photos.read);
  expect(screen.getByLabelText(labelCopy.vi.photos.photo(1))).toBeOnTheScreen();
  answers.read = () => new Promise(() => undefined);
  await press(labelCopy.vi.photos.read);
  expect(reads()).toHaveLength(2);
  expect(reads()[1].signal?.aborted).toBe(false);
  unmount();
  expect(reads()[1].signal?.aborted).toBe(true);
});

test('a double tap reads once, and a stopped reading does not come back', async () => {
  let answer: (value: LabelReading) => void = () => undefined;
  answers.read = () => new Promise((resolve) => { answer = resolve; });
  await open('vi');
  await press(labelCopy.vi.code.without);
  await press(labelCopy.vi.photos.take);
  const read = button(labelCopy.vi.photos.read);
  await act(async () => { fireEvent.press(read); fireEvent.press(read); });
  await screen.findByRole('button', { name: labelCopy.vi.photos.stop });
  expect(reads()).toHaveLength(1);
  await press(labelCopy.vi.photos.stop);
  await act(async () => { answer(reading); });
  expect(await screen.findByRole('button', { name: labelCopy.vi.photos.read })).toBeEnabled();
});

test('a failed save keeps the corrected number and sends the same id again', async () => {
  answers.create = () => { throw new TypeError('Network request failed'); };
  await open('vi');
  await readLabel('vi');
  fireEvent.changeText(screen.getByLabelText(/^Muối/), '1,3');
  await confirm('vi');
  await waitFor(() => expect(button(labelCopy.vi.matchesLabel)).toBeEnabled());
  expect(screen.getByLabelText(/^Muối/).props.value).toBe('1,3');
  await press(labelCopy.vi.matchesLabel);
  await waitFor(() => expect(creates()).toHaveLength(2));
  expect(creates()[1].body).toMatchObject({ nutrients: { saltG: 1.3 }, requestId: creates()[0].body!.requestId });
  expect(creates()[0].body!.requestId).toMatch(/^id-/);
});

test('one more photo is read with the first one and keeps what was corrected', async () => {
  answers.read = () => ({ ...reading, ingredientsJa: '', ingredientsVi: '', allergens: [], ingredientsComplete: false });
  await open('vi');
  await readLabel('vi');
  fireEvent.changeText(screen.getByLabelText(/^Muối/), '1,3');
  await press(labelCopy.vi.check.morePhotos);
  await press(labelCopy.vi.photos.take);
  answers.read = () => reading;
  await press(labelCopy.vi.photos.read);
  expect(await screen.findByText(reading.ingredientsJa)).toBeOnTheScreen();
  expect((reads()[1].body as unknown as FormData).getAll('files')).toHaveLength(2);
  expect(screen.getByLabelText(/^Muối/).props.value).toBe('1,3');
});

test('the back button goes from the numbers to the photos and back without a second reading', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await open('vi');
  await readLabel('vi');
  await act(async () => { listen.mock.calls.at(-1)![1](); });
  await press(labelCopy.vi.photos.again);
  expect(button(labelCopy.vi.matchesLabel)).toBeOnTheScreen();
  expect(reads()).toHaveLength(1);
});

test('an own label is changed in place, the one of someone else is copied', async () => {
  answers.find = () => stored({ barcode: code });
  const { unmount } = await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await press(labelCopy.vi.result.edit);
  await press(labelCopy.vi.matchesLabel);
  await waitFor(() => expect(sent('api/food-labels/41', 'PUT')).toHaveLength(1));
  expect(sent('api/food-labels/41', 'PUT')[0].body).toMatchObject({ barcode: code });
  expect(creates()).toHaveLength(0);
  unmount();
  answers.find = () => stored({ barcode: code }, false);
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await press(labelCopy.vi.result.edit);
  await press(labelCopy.vi.matchesLabel);
  await waitFor(() => expect(creates()).toHaveLength(1));
  expect(creates()[0].body).toMatchObject({ barcode: code });
});

test('typing everything works without the AI', async () => {
  await open('vi');
  await press(labelCopy.vi.code.without);
  await press(labelCopy.vi.photos.typeIn);
  fireEvent.changeText(screen.getByLabelText(labelCopy.vi.check.name), 'Mì ly');
  fireEvent.changeText(screen.getByLabelText(/^Năng lượng/), '350');
  await press(labelCopy.vi.matchesLabel);
  await waitFor(() => expect(creates()).toHaveLength(1));
  expect(creates()[0].body).toMatchObject({ source: 'manual', nameVi: 'Mì ly', nutrients: { calories: 350, saltG: null } });
  expect(reads()).toHaveLength(0);
  expect(screen.queryByText(todayCopy.vi.saving)).toBeNull();
});

describe('one product never gets what belongs to another', () => {
  const scan = (data: string) => act(async () => { mockScan?.({ data, type: 'ean13' }); });
  const changes = () => sent('api/food-labels/41', 'PUT');
  const back = 'Quay lại';

  test('a stored label opens without the photo taken before', async () => {
    await open('vi');
    await press(labelCopy.vi.code.without);
    await press(labelCopy.vi.photos.take);
    await press(back);
    answers.find = () => stored({ barcode: code });
    await scan(code);
    await press(labelCopy.vi.result.edit);
    expect(screen.queryByLabelText(labelCopy.vi.photos.photo(1))).toBeNull();
    await press(labelCopy.vi.matchesLabel);
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0].body).toMatchObject({ barcode: code });
  });

  test('new photos for a barcode of a shop make a new food', async () => {
    const shop = '2006282196057';
    answers.find = () => stored({ barcode: shop });
    await open('vi');
    await scan(shop);
    expect(screen.getByText(labelCopy.vi.storeCode)).toBeOnTheScreen();
    await press(labelCopy.vi.result.retake);
    await press(labelCopy.vi.photos.take);
    await press(labelCopy.vi.photos.read);
    await screen.findByRole('button', { name: labelCopy.vi.matchesLabel });
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ barcode: shop });
    expect(changes()).toHaveLength(0);
  });

  test('a photo that is ready after the person went back is thrown away', async () => {
    let ready: (photo: { uri: string; name: string; type: string }) => void = () => undefined;
    jest.mocked(pickLabelPhoto).mockImplementationOnce(() => new Promise((resolve) => { ready = resolve; }));
    await open('vi');
    await press(labelCopy.vi.code.without);
    await press(labelCopy.vi.photos.take);
    await press(back);
    await scan(code);
    await act(async () => { ready({ uri: 'file:///cache/late.jpg', name: 'label.jpg', type: 'image/jpeg' }); });
    expect(screen.queryByLabelText(labelCopy.vi.photos.photo(1))).toBeNull();
    expect(forgetPhoto).toHaveBeenCalledWith('file:///cache/late.jpg');
  });

  test('a code the person gave up is not saved with the next product', async () => {
    answers.find = () => { throw new TypeError('Network request failed'); };
    await open('vi');
    await scan(code);
    await screen.findByRole('button', { name: labelCopy.vi.code.another });
    await press(labelCopy.vi.code.another);
    // Counted: printing the element for each failed try takes almost as long as waitFor waits.
    await waitFor(() => expect(screen.queryAllByRole('button', { name: labelCopy.vi.code.another }).length).toBe(0));
    await readLabel('vi');
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ barcode: null });
  });

  test('going back to the barcode and on again keeps the photo and the code', async () => {
    answers.find = () => { throw new TypeError('Network request failed'); };
    await open('vi');
    await scan(code);
    await screen.findByRole('button', { name: labelCopy.vi.code.another });
    await press(labelCopy.vi.code.without);
    await press(labelCopy.vi.photos.take);
    await press(back);
    await press(labelCopy.vi.code.without);
    expect(screen.getByLabelText(labelCopy.vi.photos.photo(1))).toBeOnTheScreen();
    await press(labelCopy.vi.photos.read);
    await screen.findByRole('button', { name: labelCopy.vi.matchesLabel });
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ barcode: code });
  });
});

describe('new photos of a stored label', () => {
  beforeEach(async () => {
    answers.find = () => stored({ barcode: code });
    await open('vi');
    await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    await press(labelCopy.vi.result.retake);
  });
  const kept = { ingredientsJa: reading.ingredientsJa, allergens: reading.allergens };

  test('typing instead starts from what is stored', async () => {
    await press(labelCopy.vi.photos.typeIn);
    await press(labelCopy.vi.matchesLabel);
    await waitFor(() => expect(sent('api/food-labels/41', 'PUT')).toHaveLength(1));
    expect(sent('api/food-labels/41', 'PUT')[0].body).toMatchObject({ ...kept, source: 'ai' });
  });

  test('without the ingredients in them, the stored ones stay and are asked about', async () => {
    answers.read = () => ({ ...reading, ingredientsJa: '', ingredientsVi: '', allergens: [], ingredientsComplete: false });
    await press(labelCopy.vi.photos.take);
    await press(labelCopy.vi.photos.read);
    expect(await screen.findByText(labelCopy.vi.confirmStored)).toBeOnTheScreen();
    await confirm('vi');
    await waitFor(() => expect(sent('api/food-labels/41', 'PUT')).toHaveLength(1));
    expect(sent('api/food-labels/41', 'PUT')[0].body).toMatchObject(kept);
  });
});

test('the meal and the amount stay while the numbers are corrected', async () => {
  answers.find = () => stored({ barcode: code });
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  fireEvent.press(screen.getByRole('radio', { name: labelCopy.vi.result.kinds.half }));
  await press(labelCopy.vi.result.edit);
  await press(labelCopy.vi.matchesLabel);
  await screen.findByRole('button', { name: labelCopy.vi.result.log });
  expect(screen.getByRole('radio', { name: labelCopy.vi.result.kinds.half })).toBeChecked();
});

test('leaving while the entry is saved closes no other screen, and a tap after it is saved adds no second one', async () => {
  let answer: () => void = () => undefined;
  const logs = () => mockRequest.mock.calls.filter(([path, options]) => options?.method === 'POST' && !path.startsWith('api/food-labels'));
  answers.find = () => stored({ barcode: code });
  const { unmount } = await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await press(labelCopy.vi.result.log);
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  await press(labelCopy.vi.result.log);
  expect(logs()).toHaveLength(1);
  unmount();
  answers.log = () => new Promise<void>((resolve) => { answer = resolve; });
  await open('vi');
  await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
  await press(labelCopy.vi.result.log);
  await waitFor(() => expect(logs()).toHaveLength(2));
  screen.unmount();
  await act(async () => { answer(); });
  expect(router.back).toHaveBeenCalledTimes(1);
});

describe('the kind of food', () => {
  const t = labelCopy.vi;
  const soup = { role: 'soup', style: 'other', hasVegetables: true } as const;
  const protein = { role: 'protein', style: 'other', hasVegetables: false } as const;
  const rice = { role: 'starch', style: 'rice', hasVegetables: false } as const;
  const choose = (name: string) => act(async () => { fireEvent.press(screen.getByRole('radio', { name })); });
  const radio = (name: string) => screen.getByRole('radio', { name });
  const changes = () => sent('api/food-labels/41', 'PUT');
  async function readAgain() {
    await press(t.photos.take);
    await press(t.photos.read);
    await screen.findByRole('button', { name: t.matchesLabel });
  }
  async function retake(view: LabelView) {
    answers.find = () => view;
    await open('vi');
    await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    await press(t.result.retake);
    await readAgain();
  }

  test.each([undefined, 'off', 'ineligible'])('asks nothing and sends nothing while suggestions are %s', async (state) => {
    if (state) suggest(state);
    answers.read = () => ({ ...reading, kind: rice });
    await open('vi');
    await readLabel('vi');
    expect(screen.queryByText(t.kind.question)).toBeNull();
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).not.toHaveProperty('kind');
  });

  test('is saved with the label, and the suggestion is read again', async () => {
    suggest();
    answers.read = () => ({ ...reading, kind: rice });
    await open('vi');
    await readLabel('vi');
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ kind: { ...rice, by: 'ai' } });
    await screen.findByText(t.checkOriginal);
    expect(client.getQueryState(['meal-suggestion', 1, '2026-12-28', 'lunch', 'vi'])?.isInvalidated).toBe(true);
  });

  test('a new reading keeps what the person chose', async () => {
    suggest();
    answers.read = () => ({ ...reading, ingredientsJa: '', kind: null });
    await open('vi');
    await readLabel('vi');
    await choose('Canh, súp');
    await choose('Có rau');
    await press(t.check.morePhotos);
    answers.read = () => ({ ...reading, kind: protein });
    await readAgain();
    expect(radio('Canh, súp')).toBeChecked();
    expect(radio('Có rau')).toBeChecked();
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ kind: { ...soup, by: 'person' } });
  });

  test('an answer stays through more photos when the suggestion is no longer in memory', async () => {
    suggest();
    answers.read = () => ({ ...reading, ingredientsJa: '', kind: null });
    await open('vi');
    await readLabel('vi');
    await choose('Canh, súp');
    await choose('Có rau');
    await press(t.check.morePhotos);
    client.removeQueries({ queryKey: ['meal-suggestion'] });
    answers.read = () => ({ ...reading, kind: protein });
    await readAgain();
    expect(radio('Canh, súp')).toBeChecked();
    expect(radio('Có rau')).toBeChecked();
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).toMatchObject({ kind: { ...soup, by: 'person' } });
  });

  test('is asked when the suggestion was read while the photos were taken', async () => {
    await open('vi');
    suggest();
    await readLabel('vi');
    expect(screen.getByText(t.kind.question)).toBeOnTheScreen();
  });

  test('does not come up while the person compares the numbers', async () => {
    answers.read = () => ({ ...reading, kind: rice });
    await open('vi');
    await readLabel('vi');
    await act(async () => { suggest(); });
    fireEvent.changeText(screen.getByLabelText(/^Muối/), '1,3');
    expect(screen.queryByText(t.kind.question)).toBeNull();
    await confirm('vi');
    await waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0].body).not.toHaveProperty('kind');
  });

  test('new photos of a stored label keep the kind the person chose', async () => {
    suggest();
    answers.read = () => ({ ...reading, kind: protein });
    await retake(stored({ barcode: code, kind: { ...soup, by: 'person' } }));
    expect(radio('Canh, súp')).toBeChecked();
    await confirm('vi');
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0].body).toMatchObject({ kind: { ...soup, by: 'person' } });
  });

  test('a refused food stays refused: opened again, and with new photos', async () => {
    const refused = { role: 'none', style: 'other', hasVegetables: false, by: 'person' } as const;
    suggest();
    answers.read = () => ({ ...reading, kind: protein });
    await retake(stored({ barcode: code, kind: refused }));
    expect(radio(t.kind.none)).toBeChecked();
    expect(radio(t.kind.roles.protein)).not.toBeChecked();
    await confirm('vi');
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0].body).toMatchObject({ kind: refused });
    await press(t.result.edit);
    expect(radio(t.kind.none)).toBeChecked();
    expect(screen.queryByText(t.kind.empty)).toBeNull();
  });

  test.each([
    ['corrected numbers', () => press(t.result.edit)],
    ['new photos', async () => { await press(t.result.retake); await readAgain(); }],
  ])('%s keep the kind that was answered on the result', async (_name, change) => {
    suggest();
    answers.find = () => stored({ barcode: code });
    answers.read = () => ({ ...reading, kind: protein });
    await open('vi');
    await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    await choose('Canh, súp');
    await choose('Có rau');
    // In place, so that it can be corrected.
    expect(radio('Có rau')).toBeChecked();
    await change();
    expect(radio('Canh, súp')).toBeChecked();
    expect(radio('Có rau')).toBeChecked();
    await confirm('vi');
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0].body).toMatchObject({ kind: { ...soup, by: 'person' } });
  });

  test('an answer that was taken back on the result does not return with corrected numbers', async () => {
    suggest();
    answers.find = () => stored({ barcode: code });
    await open('vi');
    await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    await choose(t.kind.roles.protein);
    await choose('Canh, súp');
    await press(t.result.edit);
    expect(radio(t.kind.roles.protein)).not.toBeChecked();
    expect(radio('Canh, súp')).toBeChecked();
    expect(screen.getByText(t.kind.missing)).toBeOnTheScreen();
  });

  test('a question that was skipped with the label is not asked again on its result, but when the food is opened anew', async () => {
    suggest();
    answers.read = () => ({ ...reading, kind: null });
    await open('vi');
    await readLabel('vi');
    expect(screen.getByText(t.kind.question)).toBeOnTheScreen();
    await confirm('vi');
    await screen.findByText(t.checkOriginal);
    expect(creates()[0].body).toMatchObject({ kind: null });
    expect(screen.queryByText(t.kind.question)).toBeNull();
    screen.unmount();

    answers.find = () => stored({ barcode: code });
    await open('vi');
    await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    expect(await screen.findByText(t.kind.question)).toBeOnTheScreen();
  });

  test('a question that was not seen with the label is asked on its result', async () => {
    await open('vi');
    await readLabel('vi');
    await act(async () => { suggest(); });
    await confirm('vi');
    await screen.findByText(t.checkOriginal);
    expect(screen.getByText(t.kind.question)).toBeOnTheScreen();
  });

  describe('said on the result', () => {
    const failure = new ApiError(500, 'server text');
    const shop = '2006282196057';
    const kinds = () => sent('api/food-labels/41/kind', 'PUT').map(({ body }) => body?.kind);
    const back = () => press(foodCopy.vi.form.back);
    async function openStored() {
      suggest();
      answers.find = () => stored({ barcode: code });
      answers.read = () => ({ ...reading, kind: protein });
      await open('vi');
      await act(async () => { mockScan?.({ data: code, type: 'ean13' }); });
    }
    async function answerSoup() {
      await choose('Canh, súp');
      await choose('Có rau');
    }
    const isSoup = () => {
      expect(radio('Canh, súp')).toBeChecked();
      expect(radio('Có rau')).toBeChecked();
    };

    test.each([
      ['correcting the numbers', () => press(t.result.edit)],
      ['new photos', async () => { await press(t.result.retake); await readAgain(); await back(); }],
    ])('a refused answer is still there, with the error, after %s', async (_name, leave) => {
      answers.kind = () => { throw failure; };
      await openStored();
      await answerSoup();
      await screen.findByRole('alert');
      await leave();
      await back();
      expect(screen.getByText(t.kind.question)).toBeOnTheScreen();
      isSoup();
      expect(screen.getByRole('alert')).toHaveTextContent(labelErrorText('vi', failure, 'save'));

      answers.kind = () => stored();
      await press(uiCopy.vi.retry);
      await waitFor(() => expect(kinds()).toEqual([soup, soup]));
      await waitFor(() => expect(screen.queryAllByRole('alert').length).toBe(0));
      isSoup();
      // Stored now, so there is nothing to ask any more.
      await press(t.result.edit);
      isSoup();
      await back();
      expect(screen.queryByText(t.kind.question)).toBeNull();
    });

    test('an answer that is still on its way is there when the person comes back', async () => {
      let answer!: (value: unknown) => void;
      answers.kind = () => new Promise((resolve) => { answer = resolve; });
      await openStored();
      await answerSoup();
      await press(t.result.edit);
      isSoup();
      await back();
      isSoup();
      expect(screen.queryByRole('alert')).toBeNull();
      await act(async () => answer(stored()));
      await act(async () => undefined);
      isSoup();
      expect(kinds()).toEqual([soup]);
    });

    test('an answer that is stored while another step is shown is not said aloud there', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
      let answer!: (value: unknown) => void;
      answers.kind = () => new Promise((resolve) => { answer = resolve; });
      await openStored();
      await answerSoup();
      await press(t.result.edit);
      await act(async () => answer(stored()));
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
      expect(announce).not.toHaveBeenCalled();
      announce.mockRestore();
    });

    test('a refused change does not hide behind the answer that was stored before', async () => {
      await openStored();
      await choose(t.kind.roles.protein);
      await waitFor(() => expect(kinds()).toHaveLength(1));
      answers.kind = () => { throw failure; };
      await choose(t.kind.none);
      await screen.findByRole('alert');
      await press(t.result.edit);
      await back();
      expect(radio(t.kind.none)).toBeChecked();
      expect(screen.getByRole('alert')).toBeOnTheScreen();
    });

    test('the label is saved after an older answer, and with the newer one', async () => {
      let answer!: (value: unknown) => void;
      answers.kind = () => new Promise((resolve) => { answer = resolve; });
      await openStored();
      await answerSoup();
      await press(t.result.edit);
      await choose(t.kind.roles.protein);
      await press(t.matchesLabel);
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
      expect(changes()).toHaveLength(0);
      await act(async () => answer(stored({ kind: { ...soup, by: 'person' } })));
      await waitFor(() => expect(changes()).toHaveLength(1));
      expect(changes()[0].body).toMatchObject({ kind: { ...protein, by: 'person' } });
      await screen.findByText(t.checkOriginal);
      await press(t.result.edit);
      expect(radio(t.kind.roles.protein)).toBeChecked();
    });

    test('an answer about one product of a shop does not go to the next one with the same code', async () => {
      let refuse!: (error: Error) => void;
      answers.kind = () => new Promise((_resolve, reject) => { refuse = reject; });
      suggest();
      answers.find = () => stored({ barcode: shop });
      answers.read = () => ({ ...reading, kind: protein });
      await open('vi');
      await act(async () => { mockScan?.({ data: shop, type: 'ean13' }); });
      await answerSoup();
      await press(t.result.retake);
      await readAgain();
      expect(radio(t.kind.roles.protein)).toBeChecked();
      await act(async () => refuse(failure));
      await confirm('vi');
      await screen.findByText(t.checkOriginal);
      expect(creates()[0].body).toMatchObject({ kind: { ...protein, by: 'ai' } });
      expect(screen.queryByText(t.kind.question)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    test('a refused answer that was then saved with the label is no longer an error', async () => {
      answers.kind = () => { throw failure; };
      await openStored();
      await answerSoup();
      await press(t.result.edit);
      await press(t.matchesLabel);
      await screen.findByText(t.checkOriginal);
      expect(changes()[0].body).toMatchObject({ kind: { ...soup, by: 'person' } });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByText(t.kind.question)).toBeNull();
    });
  });

  test('a stored kind this app does not know gives way to a guess', async () => {
    suggest();
    answers.read = () => ({ ...reading, kind: protein });
    await retake(stored({ barcode: code, kind: { ...soup, role: 'dessert' as 'soup', by: 'person' } }));
    expect(radio(t.kind.roles.protein)).toBeChecked();
  });

  test('a guess gives way to a newer guess', async () => {
    suggest();
    answers.read = () => ({ ...reading, ingredientsJa: '', kind: rice });
    await open('vi');
    await readLabel('vi');
    await press(t.check.morePhotos);
    answers.read = () => ({ ...reading, kind: protein });
    await readAgain();
    expect(radio(t.kind.roles.protein)).toBeChecked();
    expect(screen.getByText(t.kind.guessed)).toBeOnTheScreen();
  });

  test.each([
    ['a stored guess', stored({ barcode: code, kind: { ...soup, by: 'ai' } })],
    ['the kind of someone else', stored({ barcode: code, kind: { ...soup, by: 'person' } }, false)],
  ])('new photos replace %s', async (_name, view) => {
    suggest();
    answers.read = () => ({ ...reading, kind: protein });
    await retake(view);
    expect(radio(t.kind.roles.protein)).toBeChecked();
    expect(screen.getByText(t.kind.guessed)).toBeOnTheScreen();
  });
});
