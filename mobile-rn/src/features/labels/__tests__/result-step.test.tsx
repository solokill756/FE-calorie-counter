import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { ApiError } from '../../../lib/api-client';
import type { Meal } from '../../diary/api';
import { forgetRequests } from '../../diary/request-ids';
import { todayCopy } from '../../diary/today-copy';
import { AllergyList } from '../allergy-list';
import { labelCopy, labelErrorText } from '../copy';
import { resetLanguageForTests, type LabelLanguage } from '../language';
import type { Portion } from '../portions';
import { ResultStep } from '../result-step';
import { useKindAnswer } from '../stored-kind';
import type { AllergyCheck, LabelView } from '../types';

const mockRequest = jest.fn();
let mockIds = 0;
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => ({ name }: { name: string }) => {
  const { createElement } = jest.requireActual('react');
  return createElement(jest.requireActual('react-native').View, { testID: `icon-${name}` });
});
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockIds}` }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: null }) }));

const check = (label: string, status: AllergyCheck['status'], more: Partial<AllergyCheck> = {}): AllergyCheck =>
  ({ label, status, hits: [], optionalOnLabels: false, cashewNote: false, ...more });

const view: LabelView = {
  foodId: 7, scannedAt: '2026-12-27T03:00:00Z', owned: true, source: 'ai', barcode: null,
  nameJa: '鮭おにぎり', nameVi: 'Cơm nắm cá hồi', nameEn: 'Salmon rice ball', brand: '',
  basis: { kind: 'package', servingAmount: null, servingsPerPackage: 1, packageAmount: 110, amountUnit: 'g' },
  nutrients: { calories: 180, proteinG: 5, fatG: 2, carbsG: 35, saltG: 1.15, sugarsG: null, fiberG: null, saturatedFatG: null },
  estimated: false, ingredientsJa: '米、鮭、大豆', ingredientsVi: 'gạo, cá hồi, đậu nành', ingredientsEn: 'rice, salmon, soy',
  allergens: [
    { key: 'soy', evidence: '大豆', level: 'contains' },
    { key: 'wheat', evidence: '小麦', level: 'may_contain' },
  ],
  ingredientsComplete: true, ingredientsConfirmed: true,
  portion: { servingSize: 1, servingUnit: 'package', servingsPerPackage: 1, amountPerServing: 110, amountUnit: 'g' },
  allergyChecks: [
    check('Eggs', 'not_seen'),
    check('Soy', 'contains', { hits: [{ key: 'soy', evidence: '大豆', level: 'contains' }] }),
    check('Fish', 'unchecked'),
    check('Milk or lactose', 'may_contain', { hits: [{ key: 'milk', evidence: '乳', level: 'may_contain' }] }),
  ],
};
const per100: LabelView = {
  ...view, basis: { ...view.basis, kind: '100g' },
  portion: { servingSize: 100, servingUnit: 'g', servingsPerPackage: null, amountPerServing: 100, amountUnit: 'g' },
};

const handlers = { onEdit: jest.fn(), onRetake: jest.fn(), onLogged: jest.fn() };
const posts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'POST');
const logButton = () => screen.getByRole('button', { name: 'Add to diary' });

function Result({ view: shown }: { view: LabelView }) {
  const [meal, changeMeal] = useState<Meal>('lunch');
  const [portion, changePortion] = useState<Portion>();
  const kindAnswer = useKindAnswer(shown);
  const skippedKind = false;
  return <ResultStep view={shown} date="2026-12-28" {...{ kindAnswer, skippedKind, meal, changeMeal, portion, changePortion }} {...handlers} />;
}

let client: QueryClient;

async function show(props: Partial<LabelView> = {}, language: LabelLanguage = 'en') {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  render(
    <QueryClientProvider client={client}>
      <Result view={{ ...view, ...props }} />
    </QueryClientProvider>,
  );
  await act(async () => undefined);
}

beforeEach(() => {
  jest.clearAllMocks();
  forgetRequests();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  mockRequest.mockImplementation(async (path: string) => (path === 'api/LogFood' ? { id: 1 } : {}));
});

test('shows the figures of the label, and a dash for what is not known', async () => {
  await show({ nutrients: { ...view.nutrients, saltG: null } });
  expect(screen.getByRole('header', { name: 'Salmon rice ball' })).toBeOnTheScreen();
  expect(screen.getByText('鮭おにぎり')).toBeOnTheScreen();
  expect(screen.getByLabelText(/180 kcal$/)).toBeOnTheScreen();
  expect(screen.getByLabelText('Protein 5 g')).toBeOnTheScreen();
  expect(screen.getByLabelText('Salt unknown')).toBeOnTheScreen();
  expect(screen.getByText('—')).toBeOnTheScreen();
  expect(screen.getByText(labelCopy.en.missingNumbers)).toBeOnTheScreen();
});

test('says the status of every declared allergy, and never ticks one as fine', async () => {
  resetLanguageForTests();
  await AsyncStorage.setItem('label-language', 'en');
  render(<AllergyList view={view} />);
  await act(async () => undefined);
  for (const status of Object.values(labelCopy.en.status)) expect(screen.getAllByText(new RegExp(status)).length).toBeGreaterThan(0);
  expect(screen.getByText('soy 「大豆」')).toBeOnTheScreen();
  expect(screen.queryByTestId('icon-check', { includeHiddenElements: true })).toBeNull();
  // Kept from screen readers, which hear the words.
  expect(screen.getAllByTestId('icon-warning', { includeHiddenElements: true })).toHaveLength(2);
});

test('lists an allergen nobody declared apart, and always asks to check the label', async () => {
  await show();
  expect(screen.getByRole('header', { name: labelCopy.en.alsoOnLabel })).toBeOnTheScreen();
  expect(screen.getByText(`wheat (${labelCopy.en.status.may_contain})`)).toBeOnTheScreen();
  expect(screen.getByText(labelCopy.en.checkOriginal)).toBeOnTheScreen();
  expect(screen.queryByText(labelCopy.en.noneFound)).toBeNull();
});

test('says when it found no allergen', async () => {
  await show({ allergens: [], allergyChecks: [] });
  expect(screen.getByText(labelCopy.en.noneFound)).toBeOnTheScreen();
  expect(screen.getByText(labelCopy.en.checkOriginal)).toBeOnTheScreen();
});

test('says that nothing was checked when there are no ingredients', async () => {
  await show({ allergens: [], allergyChecks: [], ingredientsJa: '' });
  expect(screen.getByText(labelCopy.en.notChecked)).toBeOnTheScreen();
  expect(screen.queryByText(labelCopy.en.noneFound)).toBeNull();
});

test('warns about a scan of somebody else only', async () => {
  await show();
  expect(screen.queryByText(/Someone else scanned/)).toBeNull();
  screen.unmount();
  await show({ owned: false });
  expect(screen.getByText(/Someone else scanned/)).toBeOnTheScreen();
});

test('opens the ingredients in the language and in Japanese', async () => {
  await show();
  expect(screen.queryByText('米、鮭、大豆')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Ingredients' }));
  expect(screen.getByText('rice, salmon, soy')).toBeOnTheScreen();
  expect(screen.getByText('米、鮭、大豆')).toBeOnTheScreen();
});

test('logs the package and then says so', async () => {
  await show();
  fireEvent.press(logButton());
  await waitFor(() => expect(handlers.onLogged).toHaveBeenCalled());
  expect(posts()[0][1].body).toMatchObject({ foodId: 7, numberOfServings: 1, servingSize: 1 });
});

test('logs a typed number of grams as the size', async () => {
  await show(per100);
  fireEvent.changeText(screen.getByLabelText('Amount (g)'), '150');
  expect(screen.getByText(/^270 kcal/)).toBeOnTheScreen();
  fireEvent.press(logButton());
  await waitFor(() => expect(handlers.onLogged).toHaveBeenCalled());
  expect(posts()[0][1].body).toMatchObject({ numberOfServings: 1, servingSize: 150 });
});

test('adds one entry when tapped twice', async () => {
  await show();
  const button = logButton();
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  await waitFor(() => expect(handlers.onLogged).toHaveBeenCalled());
  expect(posts()).toHaveLength(1);
});

test('keeps the amount after a failed save and repeats the same request', async () => {
  mockRequest.mockImplementation(async (path: string) => {
    // No answer of the server: nobody knows whether it arrived.
    if (path === 'api/LogFood') throw new TypeError('Network request failed');
    return {};
  });
  await show(per100);
  fireEvent.changeText(screen.getByLabelText('Amount (g)'), '150');
  fireEvent.press(logButton());
  expect(await screen.findByText(todayCopy.en.saveFailed)).toBeOnTheScreen();
  expect(screen.getByDisplayValue('150')).toBeOnTheScreen();
  await waitFor(() => expect(logButton()).toBeEnabled());
  fireEvent.press(logButton());
  await waitFor(() => expect(posts()).toHaveLength(2));
  expect(posts()[1][1].body.requestId).toBe(posts()[0][1].body.requestId);
  expect(handlers.onLogged).not.toHaveBeenCalled();
});

test('cannot log an amount of 0', async () => {
  await show(per100);
  fireEvent.changeText(screen.getByLabelText('Amount (g)'), '0');
  expect(logButton()).toBeDisabled();
});

test('goes back to correct the numbers or to take new photos', async () => {
  await show();
  fireEvent.press(screen.getByRole('button', { name: 'Correct numbers' }));
  fireEvent.press(screen.getByRole('button', { name: 'Retake photos' }));
  expect(handlers.onEdit).toHaveBeenCalled();
  expect(handlers.onRetake).toHaveBeenCalled();
});

describe('the kind of a food that was scanned before', () => {
  const t = labelCopy.vi.kind;
  const rice = { role: 'starch', style: 'rice', hasVegetables: false } as const;
  const protein = { role: 'protein', style: 'other', hasVegetables: false } as const;
  const refused = { role: 'none', style: 'other', hasVegetables: false } as const;
  const suggestion = ['meal-suggestion', 1, '2026-12-28', 'lunch', 'vi'];
  /** As after Today has read a suggestion. */
  const suggest = (state = 'meal') => client.setQueryData(suggestion, { state });
  const radio = (name: string) => screen.getByRole('radio', { name });
  const choose = (name: string) => act(async () => { fireEvent.press(radio(name)); });
  const puts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'PUT');
  const kinds = () => puts().map(([, { body }]) => body.kind);

  test('asks for the kind of an older scan and saves it at once', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    expect(screen.getByRole('header', { name: 'Món này là gì trong bữa ăn?' })).toBeOnTheScreen();
    expect(screen.queryByText(t.editWarning)).toBeNull();
    await choose('Cơm, bánh mì, mì');
    expect(mockRequest).not.toHaveBeenCalled();
    await choose('Cơm');
    await waitFor(() => expect(puts()).toEqual([['api/food-labels/7/kind', expect.objectContaining({ method: 'PUT', body: { kind: rice } })]]));
    await waitFor(() => expect(client.getQueryState(suggestion)?.isInvalidated).toBe(true));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('saves a refusal at once, and it can be taken back', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.none);
    await waitFor(() => expect(kinds()).toEqual([refused]));
    expect(radio(t.none)).toBeChecked();
    await choose(t.roles.protein);
    await waitFor(() => expect(kinds()).toEqual([refused, protein]));
    expect(radio(t.roles.protein)).toBeChecked();
    expect(radio(t.none)).not.toBeChecked();
  });

  test.each<[string, Partial<LabelView>]>([
    ['the scan of someone else', { owned: false, kind: null }],
    ['one that has its kind', { kind: { ...rice, by: 'ai' } }],
    ['one that the person refused', { kind: { ...refused, by: 'person' } }],
  ])('does not ask about %s', async (_name, change) => {
    suggest();
    await show(change, 'vi');
    expect(screen.queryByText(t.question)).toBeNull();
  });

  test.each([undefined, 'off', 'ineligible'])('asks nothing while suggestions are %s', async (state) => {
    if (state) suggest(state);
    await show({ kind: null }, 'vi');
    expect(screen.queryByText(t.question)).toBeNull();
  });

  test('says when the kind was not saved, and keeps the answer', async () => {
    const failure = new ApiError(500, 'server text');
    mockRequest.mockRejectedValue(failure);
    suggest();
    await show({ kind: null }, 'vi');
    await choose('Cơm, bánh mì, mì');
    await choose('Cơm');
    expect(await screen.findByRole('alert')).toHaveTextContent(labelErrorText('vi', failure, 'save'));
    expect(radio('Cơm')).toBeChecked();
    expect(client.getQueryState(suggestion)?.isInvalidated).toBe(false);

    mockRequest.mockResolvedValue({});
    await choose('Cơm');
    await waitFor(() => expect(kinds()).toEqual([rice, rice]));
    await waitFor(() => expect(screen.queryAllByRole('alert').length).toBe(0));
  });

  test.each(['vi', 'ja', 'en'] as const)('says in %s that an answer was stored, once it is', async (language) => {
    const copy = labelCopy[language].kind;
    const saved = { vi: 'Đã lưu câu trả lời.', ja: '回答を保存しました。', en: 'Answer saved.' }[language];
    const answers: { resolve(value: unknown): void; reject(error: Error): void }[] = [];
    mockRequest.mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }); }));
    suggest();
    await show({ kind: null }, language);
    await choose(copy.roles.protein);
    expect(screen.queryByText(saved)).toBeNull();
    await act(async () => answers[0].resolve({}));
    expect(await screen.findByText(saved)).toBeOnTheScreen();
    expect(within(screen.getByTestId('kind-line')).getByText(saved)).toBeOnTheScreen();
    expect(screen.getByTestId('kind-line')).toHaveProp('accessibilityLiveRegion', 'polite');

    // Neither for the next answer while it is on its way, nor when it is refused, nor for a half one.
    await choose(copy.none);
    expect(screen.queryByText(saved)).toBeNull();
    await act(async () => answers[1].reject(new TypeError('Network request failed')));
    await screen.findByRole('alert');
    expect(screen.queryByText(saved)).toBeNull();
    await choose(copy.roles.soup);
    await waitFor(() => expect(answers).toHaveLength(3));
    await act(async () => answers[2].resolve({}));
    await waitFor(() => expect(screen.queryAllByRole('alert').length).toBe(0));
    expect(screen.queryByText(saved)).toBeNull();
    expect(screen.getByText(copy.missing)).toBeOnTheScreen();
  });

  test.each(['ios', 'android'] as const)('a stored answer is said aloud once on %s', async (system) => {
    const os = jest.replaceProperty(Platform, 'OS', system);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.protein);
    await screen.findByText('Đã lưu câu trả lời.');
    // Android reads the live region.
    expect(announce.mock.calls).toEqual(system === 'ios' ? [['Đã lưu câu trả lời.']] : []);

    // Not for an answer that is stored after the person left.
    let answer!: (value: unknown) => void;
    mockRequest.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    await choose(t.none);
    announce.mockClear();
    screen.unmount();
    await act(async () => answer({}));
    expect(announce).not.toHaveBeenCalled();
    os.restore();
    announce.mockRestore();
  });

  test('an answer that is stored is not sent again, but one after a failed change is', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.protein);
    await screen.findByText('Đã lưu câu trả lời.');
    await choose(t.roles.protein);
    expect(kinds()).toEqual([protein]);
    expect(screen.getByText('Đã lưu câu trả lời.')).toBeOnTheScreen();

    mockRequest.mockRejectedValueOnce(new TypeError('Network request failed'));
    await choose(t.none);
    await screen.findByRole('alert');
    // It may have been stored after all, so the answer from before has to be sent.
    await choose(t.roles.protein);
    await waitFor(() => expect(kinds()).toEqual([protein, refused, protein]));
    await waitFor(() => expect(screen.queryAllByRole('alert').length).toBe(0));
  });

  test.each<[string, string, typeof protein | null]>([
    ['an answer', t.roles.protein, protein],
    ['a half one', t.roles.starch, null],
  ])('%s that is on its way is not sent a second time', async (_name, role, sent) => {
    suggest();
    await show({ kind: null }, 'vi');
    // So that there is something to take back.
    await choose(t.none);
    await screen.findByText('Đã lưu câu trả lời.');
    let store!: (value: unknown) => void;
    mockRequest.mockImplementation(() => new Promise((resolve) => { store = resolve; }));
    await choose(role);
    await choose(role);
    await act(async () => store({}));
    await act(async () => undefined);
    expect(kinds()).toEqual([refused, sent]);
    expect(radio(role)).toBeChecked();
    // And not after it was stored.
    await choose(role);
    expect(kinds()).toEqual([refused, sent]);
  });

  test('the place that is read aloud stays when there is nothing to say', async () => {
    mockRequest.mockImplementation(() => new Promise(() => undefined));
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.protein);
    // Android reads only what changes in a live region that is already there.
    expect(screen.getByTestId('kind-line')).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(within(screen.getByTestId('kind-line')).queryAllByText(/./).length).toBe(0);
  });

  test('the line about the answer stands below all of its buttons', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    const inOrder = (...parts: string[]) => {
      const text = JSON.stringify(screen.toJSON());
      const places = parts.map((part) => text.lastIndexOf(part));
      expect(places).not.toContain(-1);
      expect(places).toEqual([...places].sort((a, b) => a - b));
    };
    inOrder(t.question, t.none, t.empty);
    await choose(t.roles.full_meal);
    inOrder(t.question, t.none, t.styles.other, t.withoutVegetables, t.missing);
    await choose(t.roles.protein);
    await screen.findByText('Đã lưu câu trả lời.');
    inOrder(t.question, t.none, 'Đã lưu câu trả lời.');
  });

  test('a half answer takes the saved one back, once', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.soup);
    await choose(t.roles.full_meal);
    expect(mockRequest).not.toHaveBeenCalled();
    await choose(t.roles.protein);
    await waitFor(() => expect(kinds()).toEqual([protein]));
    await choose(t.roles.starch);
    expect(screen.getByText(t.missing)).toBeOnTheScreen();
    await choose(t.roles.soup);
    await choose(t.roles.full_meal);
    await choose(t.styles.rice);
    await waitFor(() => expect(kinds()).toEqual([protein, null]));
    await choose(t.withVegetables);
    await waitFor(() => expect(kinds()).toEqual([protein, null, { role: 'full_meal', style: 'rice', hasVegetables: true }]));
  });

  test('a half answer that could not be saved says so, and the next one is sent again', async () => {
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.protein);
    const failure = new ApiError(500, 'server text');
    mockRequest.mockRejectedValueOnce(failure);
    await choose(t.roles.starch);
    expect(await screen.findByRole('alert')).toHaveTextContent(labelErrorText('vi', failure, 'save'));
    expect(radio(t.roles.starch)).toBeChecked();
    await choose(t.roles.soup);
    await waitFor(() => expect(kinds()).toEqual([protein, null, null]));
    await waitFor(() => expect(screen.queryAllByRole('alert').length).toBe(0));
  });

  test('sends quick answers one after another, and the last one counts', async () => {
    const answers: { resolve(value: unknown): void; reject(error: Error): void }[] = [];
    mockRequest.mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }); }));
    suggest();
    await show({ kind: null }, 'vi');
    await choose(t.roles.protein);
    await choose(t.roles.fruit_dairy);
    await choose(t.none);
    expect(kinds()).toEqual([protein]);
    await act(async () => answers[0].reject(new TypeError('Network request failed')));
    await waitFor(() => expect(puts()).toHaveLength(2));
    await act(async () => answers[1].resolve({}));
    await waitFor(() => expect(puts()).toHaveLength(3));
    await act(async () => answers[2].resolve({}));
    expect(kinds()).toEqual([protein, { ...protein, role: 'fruit_dairy' }, refused]);
    expect(radio(t.none)).toBeChecked();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

test('has no Latin words in Japanese', async () => {
  client.setQueryData(['meal-suggestion', 1], { state: 'meal' });
  await show({ owned: false, estimated: true, nutrients: { ...view.nutrients, saltG: null } }, 'ja');
  fireEvent.press(screen.getByRole('button', { name: labelCopy.ja.ingredients }));
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === 'string') texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node) {
      const { props, children } = node as { props: Record<string, unknown>; children: unknown };
      if (typeof props.accessibilityLabel === 'string') texts.push(props.accessibilityLabel);
      walk(children);
    }
  };
  walk(screen.toJSON());
  expect(within(screen.root).getByText('米、鮭、大豆')).toBeOnTheScreen();
  expect(texts.join(' ').replace(/kcal|ml|AI|g/g, '')).not.toMatch(/[A-Za-z]/);
});
