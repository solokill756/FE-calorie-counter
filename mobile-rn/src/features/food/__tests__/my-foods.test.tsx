import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { Alert, BackHandler } from 'react-native';
import MyFood from '../../../app/food/my';
import SearchFood from '../../../app/food/search';
import SavedMeals from '../../../app/meals';
import { uiCopy } from '../../../components/ui-copy';
import { ApiError } from '../../../lib/api-client';
import { pickImage, uploadImage } from '../../../lib/media-upload';
import { todayCopy } from '../../diary/today-copy';
import { labelCopy } from '../../labels/copy';
import { foodCopy } from '../food-copy';

type Options = { method?: string; body?: Record<string, unknown>; query?: Record<string, unknown> };
const mockRequest = jest.fn();
let mockProfile: object | null;
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('../../../lib/media-upload', () => ({
  pickImage: jest.fn(), uploadImage: jest.fn(), CameraAccessError: class extends Error {},
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }) }));
jest.mock('../warning-dialog', () => ({ agreeOnce: async () => true }));

const rice = { id: 1, description: 'Rice', brandName: 'Akita', calories: 150, servingSize: 1, servingUnit: 'bowl',
  servingsPerContainer: 1, proteinG: 2.5, sodiumMg: 435, sugarsG: null, saturatedFatG: null, potassiumMg: null };
let foods: Record<string, unknown>[];
let meals: Record<string, unknown>[];
let client: QueryClient;

/** A small server; `before` can hold back or refuse a request. */
function serve(before?: (path: string, options?: Options) => unknown) {
  mockRequest.mockImplementation(async (path: string, options?: Options) => {
    const answer = before?.(path, options);
    if (answer !== undefined) return answer;
    const id = Number(path.split('/')[2]);
    if (options?.method === 'DELETE') {
      foods = path.startsWith('api/Food') ? foods.filter((item) => item.id !== id) : foods;
      meals = path.startsWith('api/Meal') ? meals.filter((item) => item.id !== id) : meals;
      return {};
    }
    if (options?.method) {
      const item = { ...rice, ...options.body, id: id || 50 };
      if (path === 'api/Meal/copy-previous') {
        meals = [...meals, { ...meals[0], ...options.body, id: 60 + meals.length }];
        return meals.at(-1);
      }
      if (path.startsWith('api/Meal')) return { ...meals[0], ...options.body };
      if (path.startsWith('api/Food')) foods = [...foods.filter((food) => food.id !== item.id), item];
      return item;
    }
    const page = (all: Record<string, unknown>[]) => {
      const size = Number(options?.query?.pageSize);
      const from = (Number(options?.query?.page) - 1) * size;
      return { items: all.slice(from, from + size), total: all.length };
    };
    if (path === 'api/Food') return page(options?.query?.mineOnly ? foods : []);
    if (path === 'api/Meal') return page(meals);
    if (path === 'api/LogFood') return { items: [] };
    if (path === 'api/dashboard/today') return {};
    return (path.startsWith('api/Meal') ? meals : foods).find((item) => item.id === id);
  });
}

function show(element: ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

const sent = (method: string, path?: string) => mockRequest.mock.calls
  .filter(([at, options]) => options?.method === method && (!path || at === path));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const riceRow = 'Rice, Akita, Food, 150 kcal';
const soupRow = 'Miso soup, Food, energy unknown';
const mealRow = 'Rice and egg, Meal, 230 kcal';

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = null;
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  foods = [rice, { id: 2, description: 'Miso soup', servingSize: 1, servingUnit: 'cup' }];
  meals = [{ id: 1, name: 'Rice and egg', items: [{ id: 9, foodId: 1, quantity: 1 }], nutritionSummary: { calories: 230 } }];
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false, staleTime: 15_000 }, mutations: { gcTime: Infinity } } });
  serve();
});

describe('the Mine tab', () => {
  async function openMine() {
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    await screen.findByRole('button', { name: riceRow });
    await screen.findByRole('button', { name: mealRow });
  }
  /** Presses Delete in the last dialog. */
  function confirm() {
    const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
    act(() => buttons?.find(({ text }) => text === 'Delete')?.onPress?.());
  }
  // Counted: printing the element for each failed try is too slow for waitFor.
  const riceGone = () => waitFor(() => expect(screen.queryAllByRole('button', { name: riceRow }).length).toBe(0));
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(() => undefined); });

  test('has a way back to the search, by the arrow and by the button of the phone', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await openMine();
    expect(screen.queryByLabelText('Search foods')).toBeNull();
    press('Go back');
    expect(screen.getByLabelText('Search foods')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Go back' })).toBeNull();
    press('Mine');
    let handled: boolean | null | undefined;
    act(() => { handled = listen.mock.lastCall![1](); });
    expect(handled).toBe(true);
    expect(screen.getByLabelText('Search foods')).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  test('says what the list is for while it is empty', async () => {
    foods = [];
    meals = [];
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    press('Mine');
    expect(await screen.findByText(foodCopy.en.mine.empty)).toBeOnTheScreen();
    expect(screen.getByText(foodCopy.en.mine.emptyHint)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Copy Previous Meal' })).toBeEnabled();
  });

  test('lists foods and saved meals together with a label for each kind', async () => {
    await openMine();
    expect(screen.getAllByText('Food')).toHaveLength(2);
    expect(screen.getAllByText('Meal')).toHaveLength(1);
  });

  test('searches foods, brands and meals with one box', async () => {
    await openMine();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'RICE');
    expect(screen.getByRole('button', { name: riceRow })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: mealRow })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: soupRow })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'akita');
    expect(screen.getByRole('button', { name: riceRow })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: mealRow })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'pizza');
    expect(screen.getByText('No results found')).toBeOnTheScreen();
  });

  test('shows unknown numbers as a dash', async () => {
    await openMine();
    expect(screen.getByText('Food · 150 kcal · 1 bowl · salt 1.1 g')).toBeOnTheScreen();
    expect(screen.getByText('Food · — kcal · 1 cup · salt —')).toBeOnTheScreen();
    expect(screen.getByText('Meal · 230 kcal · salt —')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: soupRow }).props.accessibilityValue).toEqual({ text: 'unknown kcal · 1 cup · salt unknown' });
  });

  test('opens the forms to create and edit', async () => {
    await openMine();
    press('Create a Food');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/food/my', params: { edit: 'new' } });
    press('Edit food: Rice, Akita');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/food/my', params: { edit: '1' } });
    press('Create a Meal');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/meals', params: { edit: 'new' } });
    press('Edit meal: Rice and egg');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/meals', params: { edit: '1' } });
  });

  test('logs a food once when + is tapped twice, and a meal by portions', async () => {
    await openMine();
    const add = screen.getByRole('button', { name: 'Add food: Rice, Akita' });
    await act(async () => { fireEvent.press(add); fireEvent.press(add); });
    expect(await screen.findByText('Added Rice to lunch (Sat, Nov 21).')).toBeOnTheScreen();
    expect(sent('POST', 'api/LogFood')).toHaveLength(1);
    expect(sent('POST', 'api/LogFood')[0][1].body).toMatchObject({ foodId: 1, meal: 'lunch', loggedOn: '2026-11-21' });

    press('Add meal: Rice and egg');
    fireEvent.changeText(screen.getByLabelText('Servings'), '1,5');
    press('Add to diary');
    expect(await screen.findByText('Added Rice and egg to lunch (Sat, Nov 21).')).toBeOnTheScreen();
    expect(sent('POST', 'api/LogFood')[1][1].body).toMatchObject({ mealId: 1, numberOfServings: 1.5, calories: 345 });
  });

  test('deletes the food and not the meal with the same number, while a search is typed', async () => {
    await openMine();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'rice');
    press('Delete food: Rice, Akita');
    expect(sent('DELETE')).toHaveLength(0);
    confirm();
    await riceGone();
    expect(sent('DELETE').map(([path]) => path)).toEqual(['api/Food/1']);
    expect(screen.getByRole('button', { name: mealRow })).toBeOnTheScreen();
    expect(screen.getByLabelText('Search my foods and meals').props.value).toBe('rice');
    press('Delete meal: Rice and egg');
    confirm();
    expect(await screen.findByText('No results found')).toBeOnTheScreen();
    expect(sent('DELETE')).toHaveLength(2);
  });

  test('sends one delete when it is confirmed twice', async () => {
    await openMine();
    press('Delete food: Rice, Akita');
    const buttons = jest.mocked(Alert.alert).mock.calls[0][2];
    await act(async () => { buttons?.[1].onPress?.(); buttons?.[1].onPress?.(); });
    await riceGone();
    expect(sent('DELETE')).toHaveLength(1);
  });

  test('a deleted food leaves the suggestion', async () => {
    client.setQueryData(['meal-suggestion', 1], { state: 'meal' });
    await openMine();
    press('Delete food: Rice, Akita');
    confirm();
    await riceGone();
    expect(client.getQueryState(['meal-suggestion', 1])?.isInvalidated).toBe(true);
  });

  test('treats a food that is already gone as deleted', async () => {
    await openMine();
    serve((_, options) => { if (options?.method === 'DELETE') { foods = foods.slice(1); throw new ApiError(404, 'Food not found'); } });
    press('Delete food: Rice, Akita');
    confirm();
    await riceGone();
    expect(screen.queryByText('Food not found')).toBeNull();
  });

  test('a search answered after the delete does not bring the food back', async () => {
    const late: ((value: unknown) => void)[] = [];
    // The All list is still loading when the food is deleted.
    serve((path, options) => (path === 'api/Food' && !options?.method && !options?.query?.mineOnly
      ? new Promise((resolve) => { late.push(resolve); }) : undefined));
    await openMine();
    press('Delete food: Rice, Akita');
    confirm();
    await riceGone();
    await act(async () => late[0]({ items: [rice] }));
    fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(late).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Rice' })).toBeNull();
    await act(async () => late[1]({ items: [] }));
  });

  test('offline, a failed delete keeps the food and can be tried again', async () => {
    await openMine();
    serve(() => { throw new Error('Network request failed'); });
    press('Delete food: Rice, Akita');
    confirm();
    expect(await screen.findByText(todayCopy.en.removeUnknown)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: riceRow })).toBeOnTheScreen();
    serve();
    press('Delete food: Rice, Akita');
    confirm();
    await riceGone();
  });

  test('one list failing still shows the other, without saying nothing is saved', async () => {
    serve((path) => { if (path === 'api/Meal') throw new Error('Network request failed'); });
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    expect(await screen.findByRole('button', { name: riceRow })).toBeOnTheScreen();
    expect(await screen.findByText(foodCopy.en.mine.mealsFailed)).toBeOnTheScreen();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'pizza');
    expect(screen.queryByText('No results found')).toBeNull();
    serve();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), '');
    press('Try again');
    expect(await screen.findByRole('button', { name: mealRow })).toBeOnTheScreen();
  });

  test('names the brand in the dialog', async () => {
    await openMine();
    press('Delete food: Rice, Akita');
    expect(jest.mocked(Alert.alert).mock.calls[0].slice(0, 2)).toEqual(['Delete food?', 'Rice, Akita']);
  });

  test('a delete confirmed while a meal is being copied still happens', async () => {
    let finish: (value: unknown) => void = () => undefined;
    serve((path) => (path === 'api/Meal/copy-previous' ? new Promise((resolve) => { finish = resolve; }) : undefined));
    await openMine();
    press('Copy Previous Meal');
    press('Delete food: Rice, Akita');
    confirm();
    await riceGone();
    expect(sent('DELETE').map(([path]) => path)).toEqual(['api/Food/1']);
    await act(async () => finish({ id: 5 }));
    expect(await screen.findByText('Copied previous meal.')).toBeOnTheScreen();
  });

  test('two deletes confirmed one after the other both happen', async () => {
    await openMine();
    press('Delete food: Rice, Akita');
    press('Delete meal: Rice and egg');
    const [first, second] = jest.mocked(Alert.alert).mock.calls.map((call) => call[2]?.[1]);
    await act(async () => { first?.onPress?.(); second?.onPress?.(); });
    await riceGone();
    await waitFor(() => expect(screen.queryAllByRole('button', { name: mealRow }).length).toBe(0));
    expect(sent('DELETE').map(([path]) => path)).toEqual(['api/Food/1', 'api/Meal/1']);
  });

  test('says so when the first of two deletes fails', async () => {
    await openMine();
    serve((path, options) => { if (options?.method === 'DELETE' && path === 'api/Food/1') throw new Error('Network request failed'); });
    press('Delete food: Rice, Akita');
    press('Delete meal: Rice and egg');
    const [first, second] = jest.mocked(Alert.alert).mock.calls.map((call) => call[2]?.[1]);
    await act(async () => { first?.onPress?.(); second?.onPress?.(); });
    await waitFor(() => expect(screen.queryAllByRole('button', { name: mealRow }).length).toBe(0));
    expect(screen.getByText(todayCopy.en.removeUnknown)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: riceRow })).toBeOnTheScreen();
  });

  test('shows and edits the 101st food and the 101st meal', async () => {
    foods = Array.from({ length: 101 }, (_, index) => ({ id: index + 1, description: `Dish ${index + 1}`, calories: 10 }));
    meals = Array.from({ length: 101 }, (_, index) => ({ id: index + 1, name: `Plate ${index + 1}`, items: [], nutritionSummary: { calories: 20 } }));
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    fireEvent.changeText(await screen.findByLabelText('Search my foods and meals'), '101');
    expect(await screen.findByRole('button', { name: 'Dish 101, Food, 10 kcal' })).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Plate 101, Meal, 20 kcal' })).toBeOnTheScreen();
    press('Edit food: Dish 101');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/food/my', params: { edit: '101' } });
  });

  test('stops loading when a page brings nothing new, and shows nothing twice', async () => {
    let asked = 0;
    serve((path, options) => {
      if (path !== 'api/Food' || options?.method || !options?.query?.mineOnly) return undefined;
      asked += 1;
      return { items: [rice], total: 5 };
    });
    await openMine();
    expect(asked).toBe(2);
    expect(screen.getAllByRole('button', { name: riceRow })).toHaveLength(1);
  });

  test('the portion screen shows salt in grams', async () => {
    await openMine();
    press(riceRow);
    expect(screen.getByText('Salt')).toBeOnTheScreen();
    expect(screen.getByText('1.1 g')).toBeOnTheScreen();
    expect(screen.queryByText('Sodium')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Servings'), '2');
    expect(screen.getByText('2.2 g')).toBeOnTheScreen();
  });

  test('copies the previous meal once when tapped twice', async () => {
    await openMine();
    const copy = screen.getByRole('button', { name: 'Copy Previous Meal' });
    await act(async () => { fireEvent.press(copy); fireEvent.press(copy); });
    expect(await screen.findByText('Copied previous meal.')).toBeOnTheScreen();
    expect(sent('POST', 'api/Meal/copy-previous')).toHaveLength(1);
  });
});

describe('the food form', () => {
  const save = () => press('Save food');
  async function savedBody(method: string) {
    save();
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(sent(method)).toHaveLength(1);
    return sent(method)[0][1].body;
  }

  test('shows eight nutrients and keeps the others behind a button', () => {
    show(<MyFood />, { edit: 'new' });
    for (const label of ['Energy (kcal)', 'Protein (g)', 'Fat (g)', 'Carbs (g)', 'Salt (g)', 'Sugars (g)', 'Saturated fat (g)', 'Fiber (g)']) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    expect(screen.queryByLabelText('Potassium (mg)')).toBeNull();
    expect(screen.getByRole('button', { name: 'More nutrients' })).toBeCollapsed();
    press('More nutrients');
    expect(screen.getByLabelText('Potassium (mg)')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fewer nutrients' })).toBeExpanded();
    expect(screen.queryByText(/sodium/i)).toBeNull();
  });

  test('creates a food from what was typed only, with salt as sodium', async () => {
    show(<MyFood />, { edit: 'new' });
    expect(screen.getByRole('button', { name: 'Save food' })).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('Food name'), ' Onigiri ');
    fireEvent.changeText(screen.getByLabelText('Energy (kcal)'), '180');
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '4,5');
    fireEvent.changeText(screen.getByLabelText('Salt (g)'), '1,1');
    fireEvent.changeText(screen.getByLabelText('Sugars (g)'), '0');
    press('More nutrients');
    fireEvent.changeText(screen.getByLabelText('Potassium (mg)'), '80');
    press('Fewer nutrients');
    expect(await savedBody('POST')).toEqual({
      description: 'Onigiri', category: 'Onigiri', brandName: '', servingSize: 1, servingUnit: 'serving', servingsPerContainer: 1,
      calories: 180, proteinG: 4.5, sodiumMg: 433, sugarsG: 0, potassiumMg: 80, requestId: 'request-1',
    });
  });

  test('asks for calories when there are macros', async () => {
    const reason = 'Enter the energy too: this food has protein, fat or carbs.';
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    expect(screen.queryByText(reason)).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Carbs (g)'), '40');
    expect(screen.getByText(reason)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save food' })).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('Energy (kcal)'), '160');
    expect(screen.queryByText(reason)).toBeNull();
    expect(await savedBody('POST')).toMatchObject({ calories: 160, totalCarbohydratesG: 40 });
  });

  test('emptied calories next to macros only ask for calories', async () => {
    show(<MyFood />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText('Energy (kcal)'), '');
    expect(screen.getByText('Enter the energy too: this food has protein, fat or carbs.')).toBeOnTheScreen();
    expect(screen.queryByText(/stay as they were/)).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '');
    expect(screen.getByText(/stay as they were: Energy, Protein\./)).toBeOnTheScreen();
  });

  test('says which empty fields are saved as 0, only for a new food', async () => {
    show(<MyFood />, { edit: 'new' });
    expect(screen.getByText('Left empty, these are saved as 0: Energy, Protein, Fat, Carbs, Salt, Fiber.')).toBeOnTheScreen();
    for (const label of ['Energy (kcal)', 'Protein (g)', 'Fat (g)', 'Carbs (g)']) fireEvent.changeText(screen.getByLabelText(label), '1');
    expect(screen.getByText('Left empty, these are saved as 0: Salt, Fiber.')).toBeOnTheScreen();
    for (const label of ['Salt (g)', 'Fiber (g)']) fireEvent.changeText(screen.getByLabelText(label), '1');
    expect(screen.queryByText(/Left empty/)).toBeNull();
    screen.unmount();
    show(<MyFood />, { edit: '1' });
    await screen.findByLabelText('Salt (g)');
    expect(screen.queryByText(/Left empty/)).toBeNull();
  });

  test('says why Save is off for the serving fields', () => {
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    fireEvent.changeText(screen.getByLabelText('Serving size'), '0');
    expect(screen.getByText('Enter a number above 0 for: Serving size.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByLabelText('Servings per container'), '');
    expect(screen.getByText('Enter a number above 0 for: Serving size, Servings per container.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save food' })).toBeDisabled();
  });

  test('names the field that is not a number, also a hidden one', () => {
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('More nutrients');
    fireEvent.changeText(screen.getByLabelText('Potassium (mg)'), 'a lot');
    press('Fewer nutrients');
    expect(screen.getByText('Enter a number for: Potassium.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save food' })).toBeDisabled();
  });

  test('saves once when tapped twice', async () => {
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    const button = screen.getByRole('button', { name: 'Save food' });
    await act(async () => { fireEvent.press(button); fireEvent.press(button); });
    await settle();
    expect(sent('POST')).toHaveLength(1);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('offline, keeps what was typed and can be saved again', async () => {
    serve(() => { throw new Error('Network request failed'); });
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    save();
    expect(await screen.findByText(foodCopy.en.form.saveUnknown)).toBeOnTheScreen();
    expect(screen.getByLabelText('Food name').props.value).toBe('Onigiri');
    expect(router.back).not.toHaveBeenCalled();
    serve();
    save();
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  test('does not go back twice when the person left while saving', async () => {
    let finish: (value: unknown) => void = () => undefined;
    serve((_, options) => (options?.method ? new Promise((resolve) => { finish = resolve; }) : undefined));
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    save();
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    screen.unmount();
    await act(async () => finish({ ...rice, id: 50 }));
    await settle();
    expect(router.back).not.toHaveBeenCalled();
  });

  test('an edit keeps unknown values unknown and does not round untouched salt', async () => {
    show(<MyFood />, { edit: '1' });
    expect((await screen.findByLabelText('Salt (g)')).props.value).toBe('1.1');
    for (const name of ['Sugars (g)', 'Saturated fat (g)']) expect(screen.getByLabelText(name).props.value).toBe('');
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '3');
    expect(await savedBody('PUT')).toEqual({
      description: 'Rice', category: 'Rice', brandName: 'Akita', servingSize: 1, servingUnit: 'bowl', servingsPerContainer: 1,
      calories: 150, proteinG: 3,
    });
  });

  test('says that an emptied number stays as saved', async () => {
    show(<MyFood />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText('Protein (g)'), '');
    expect(screen.getByText('A saved number can be changed but not removed. These stay as they were: Protein.')).toBeOnTheScreen();
    expect(await savedBody('PUT')).not.toHaveProperty('proteinG');
  });

  test('opens again with the values just saved', async () => {
    // Reading the one food again takes longer than closing the form.
    serve((path, options) => (path === 'api/Food/1' && !options?.method ? new Promise(() => undefined) : undefined));
    client.setQueryData(['foods', 'mine'], { items: foods });
    show(<MyFood />, { edit: '1' });
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '3');
    await savedBody('PUT');
    screen.unmount();
    await settle();
    show(<MyFood />, { edit: '1' });
    expect((await screen.findByLabelText('Protein (g)')).props.value).toBe('3');
  });

  test('a changed food leaves the suggestion', async () => {
    client.setQueryData(['meal-suggestion', 1], { state: 'done_today' });
    serve((path) => { if (path === 'api/food-labels/1') throw new ApiError(404, 'Not found'); });
    show(<MyFood />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText('Protein (g)'), '3');
    await savedBody('PUT');
    expect(client.getQueryState(['meal-suggestion', 1])?.isInvalidated).toBe(true);
  });

  describe('of a food that was scanned', () => {
    const t = labelCopy.en.kind;
    const protein = { role: 'protein', style: 'other', hasVegetables: false };
    const label = (kind: object | null) => ({ foodId: 1, owned: true, kind });
    const labelPath = 'api/food-labels/1';
    const radio = (name: string) => screen.getByRole('radio', { name });
    const asked = () => mockRequest.mock.calls.filter(([path]) => path.startsWith('api/food-labels'));
    const suggest = (state = 'meal') => client.setQueryData(['meal-suggestion', 1], { state });
    const answerLabel = (answer: () => unknown) => serve((path) => {
      if (path === labelPath) return answer();
      return path === `${labelPath}/kind` ? {} : undefined;
    });

    test('editing a scanned food asks for its kind', async () => {
      suggest();
      answerLabel(() => label(null));
      show(<MyFood />, { edit: '1' });
      expect(await screen.findByRole('header', { name: t.question })).toBeOnTheScreen();
      expect(screen.queryByText(t.editWarning)).toBeNull();
      expect(screen.getByText(t.empty)).toBeOnTheScreen();
      fireEvent.press(radio(t.roles.protein));
      await waitFor(() => expect(sent('PUT').map(([path, options]) => [path, options.body]))
        .toEqual([[`${labelPath}/kind`, { kind: protein }]]));
      expect(radio(t.roles.protein)).toBeChecked();
      await waitFor(() => expect(client.getQueryState(['meal-suggestion', 1])?.isInvalidated).toBe(true));
      // The form is still open, with what was typed.
      expect(router.back).not.toHaveBeenCalled();
    });

    test('comes below the numbers, so that no field moves when it arrives', async () => {
      suggest();
      answerLabel(() => label(null));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      const text = JSON.stringify(screen.toJSON());
      const places = ['Protein (g)', foodCopy.en.food.more, t.question].map((part) => text.indexOf(part));
      expect(places).not.toContain(-1);
      expect(places).toEqual([...places].sort((a, b) => a - b));
    });

    test.each([
      ['Energy (kcal)', '151', '150'], ['Protein (g)', '3', '2.50'], ['Fat (g)', '1', ''], ['Carbs (g)', '30', ''],
      ['Salt (g)', '1.3', '1.1'], ['Saturated fat (g)', '0', ''], ['Serving size', '2', '1'], ['Serving unit', 'cup', 'bowl'],
    ])('says what a change of %s does, until it is taken back', async (field, other, same) => {
      suggest();
      answerLabel(() => label({ ...protein, by: 'person' }));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      expect(screen.queryByText(t.editWarning)).toBeNull();
      fireEvent.changeText(screen.getByLabelText(field), other);
      expect(screen.getByText(t.editWarning)).toBeOnTheScreen();
      // In the footer: below everything that scrolls, and above the button.
      const text = JSON.stringify(screen.toJSON());
      expect(text.indexOf(t.editWarning)).toBeGreaterThan(text.indexOf(t.question));
      expect(text.indexOf(t.editWarning)).toBeLessThan(text.lastIndexOf('Save food'));
      fireEvent.changeText(screen.getByLabelText(field), same);
      expect(screen.queryByText(t.editWarning)).toBeNull();
    });

    test('says nothing about a change that the label does not have', async () => {
      suggest();
      answerLabel(() => label({ ...protein, by: 'person' }));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      press(foodCopy.en.food.more);
      for (const field of ['Food name', 'Sugars (g)', 'Fiber (g)', 'Potassium (mg)', 'Servings per container']) {
        fireEvent.changeText(screen.getByLabelText(field), '7');
      }
      expect(screen.queryByText(t.editWarning)).toBeNull();
      // An emptied number stays as it is saved, and what is no number cannot be saved.
      for (const text of ['', '-', 'x']) fireEvent.changeText(screen.getByLabelText('Protein (g)'), text);
      fireEvent.changeText(screen.getByLabelText('Serving unit'), '');
      expect(screen.queryByText(t.editWarning)).toBeNull();
    });

    test('a unit of the label that is typed over is a change, in the words of the app', async () => {
      foods = [{ ...rice, servingUnit: 'package' }];
      suggest();
      answerLabel(() => label({ ...protein, by: 'person' }));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      fireEvent.changeText(screen.getByLabelText('Serving unit'), 'gói');
      expect(screen.getByText(t.editWarning)).toBeOnTheScreen();
      expect([labelCopy.vi, labelCopy.ja, labelCopy.en].map(({ kind }) => kind.editWarning)).toEqual([
        expect.stringContaining('số hoặc đơn vị'), expect.stringContaining('数値や単位'), expect.stringContaining('numbers or the unit'),
      ]);
    });

    test('shows the stored answer, also a refusal, and it can be changed', async () => {
      suggest();
      answerLabel(() => label({ ...protein, role: 'none', by: 'person' }));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      expect(radio(t.none)).toBeChecked();
      expect(sent('PUT')).toHaveLength(0);
      fireEvent.press(radio(t.roles.protein));
      await waitFor(() => expect(sent('PUT')).toHaveLength(1));
      expect(radio(t.none)).not.toBeChecked();
    });

    test.each([['ai', 1], ['person', 0]])('a tap on the answer that is stored by %s sends %s', async (by, times) => {
      suggest();
      answerLabel(() => label({ ...protein, by }));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      fireEvent.press(radio(t.roles.protein));
      await settle();
      expect(sent('PUT')).toHaveLength(times);
      expect(radio(t.roles.protein)).toBeChecked();
    });

    test.each([
      ['saved', (resolve: (value: unknown) => void) => resolve({}), t.roles.protein],
      ['refused', (_resolve: unknown, reject: (error: Error) => void) => reject(new ApiError(500, 'no')), t.none],
    ])('opened again while an answer is on its way, it reads the label once that is %s', async (_name, finish, chosen) => {
      const refusal = { ...protein, role: 'none', by: 'person' };
      let kind: object = refusal;
      let end!: () => void;
      suggest();
      serve((path) => {
        if (path === labelPath) return label(kind);
        return path === `${labelPath}/kind`
          ? new Promise((resolve, reject) => { end = () => finish(resolve, reject); }) : undefined;
      });
      const reads = () => mockRequest.mock.calls.filter(([path]) => path === labelPath);
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      fireEvent.press(radio(t.roles.protein));
      await waitFor(() => expect(sent('PUT')).toHaveLength(1));
      screen.unmount();
      await settle();

      show(<MyFood />, { edit: '1' });
      await screen.findByLabelText('Protein (g)');
      await settle();
      expect(reads()).toHaveLength(1);
      expect(screen.queryByText(t.question)).toBeNull();
      if (chosen === t.roles.protein) kind = { ...protein, by: 'person' };
      await act(async () => end());
      await screen.findByText(t.question);
      expect(radio(chosen)).toBeChecked();
      expect(reads()).toHaveLength(2);

      // Its own answers do not take the question away, and are no reason to read again.
      fireEvent.press(radio(t.roles.fruit_dairy));
      await waitFor(() => expect(sent('PUT')).toHaveLength(2));
      await settle();
      expect(radio(t.roles.fruit_dairy)).toBeChecked();
      await act(async () => end());
      await settle();
      expect(radio(t.roles.fruit_dairy)).toBeChecked();
      expect(screen.queryAllByRole('alert')).toHaveLength(chosen === t.none ? 1 : 0);
      expect(reads()).toHaveLength(2);
    });

    test('a half answer takes the stored kind back before the next one is saved, also when that is slow', async () => {
      const rice = { role: 'starch', style: 'rice', hasVegetables: false };
      const stored = label({ ...protein, by: 'ai' });
      const late: ((value: unknown) => void)[] = [];
      suggest();
      serve((path) => {
        if (path === labelPath) return stored;
        return path === `${labelPath}/kind` ? new Promise((resolve) => { late.push(resolve); }) : undefined;
      });
      const kinds = () => sent('PUT', `${labelPath}/kind`).map(([, { body }]) => body.kind);
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      fireEvent.press(radio(t.roles.starch));
      fireEvent.press(radio(t.styles.rice));
      await settle();
      expect(kinds()).toEqual([null]);
      // The answer comes late, and with an older kind.
      await act(async () => late[0](stored));
      await waitFor(() => expect(kinds()).toEqual([null, rice]));
      expect(radio(t.roles.starch)).toBeChecked();
      expect(radio(t.styles.rice)).toBeChecked();
      await act(async () => late[1](label(null)));
      await settle();
      expect(radio(t.styles.rice)).toBeChecked();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    test('opened again, it shows the answer that was saved', async () => {
      suggest();
      let kind: object | null = null;
      answerLabel(() => label(kind));
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      screen.unmount();
      await settle();
      kind = { ...protein, by: 'person' };
      show(<MyFood />, { edit: '1' });
      await screen.findByText(t.question);
      expect(radio(t.roles.protein)).toBeChecked();
    });

    test.each<[string, () => unknown]>([
      ['a food that was typed in', () => { throw new ApiError(404, 'Not found'); }],
      ['a label that cannot be read', () => { throw new Error('Network request failed'); }],
      ['a label that is still loading', () => new Promise(() => undefined)],
    ])('editing %s asks nothing', async (_name, answer) => {
      suggest();
      answerLabel(answer);
      show(<MyFood />, { edit: '1' });
      await screen.findByLabelText('Protein (g)');
      fireEvent.changeText(screen.getByLabelText('Protein (g)'), '9');
      await settle();
      expect(asked()).toHaveLength(1);
      expect(screen.queryByText(t.question)).toBeNull();
      expect(screen.queryByText(t.editWarning)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByLabelText('Loading')).toBeNull();
    });

    test.each([
      ['while suggestions are off', { edit: '1' }, 'off'], ['before a suggestion was read', { edit: '1' }, undefined],
      ['for a new food', { edit: 'new' }, 'meal'],
    ])('reads no label %s', async (_name, params, state) => {
      if (state) suggest(state);
      show(<MyFood />, params);
      await screen.findByLabelText('Protein (g)');
      await settle();
      expect(asked()).toHaveLength(0);
    });
  });

  test('says so when the food cannot be loaded', async () => {
    serve(() => { throw new Error('Network request failed'); });
    show(<MyFood />, { edit: '1' });
    expect(await screen.findByText(foodCopy.en.form.loadFailed)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});

test('the meal form opens the meal it was given, without a list', async () => {
  show(<SavedMeals />, { edit: '1' });
  expect((await screen.findByLabelText('Meal name')).props.value).toBe('Rice and egg');
  expect(screen.queryByLabelText('Search my meals')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Meal name'), 'Egg rice');
  press('Save meal');
  await waitFor(() => expect(sent('PUT', 'api/Meal/1')).toHaveLength(1));
  expect(sent('PUT', 'api/Meal/1')[0][1].body).toMatchObject({ name: 'Egg rice' });
});

test('the meal form says so when the meal cannot be loaded', async () => {
  serve(() => { throw new Error('Network request failed'); });
  show(<SavedMeals />, { edit: '1' });
  expect(await screen.findByText(foodCopy.en.form.loadFailed)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Meal name')).toBeNull();
});

test('creates one meal when Save is tapped twice', async () => {
  serve((path, options) => (path === 'api/Meal' && options?.method ? { id: 3, name: 'Bento', items: [] } : undefined));
  show(<SavedMeals />, { edit: 'new' });
  fireEvent.changeText(screen.getByLabelText('Meal name'), 'Bento');
  const button = screen.getByRole('button', { name: 'Save meal' });
  await act(async () => { fireEvent.press(button); fireEvent.press(button); });
  await settle();
  expect(sent('POST')).toHaveLength(1);
});

test('a new meal gets its ingredients in the same form', async () => {
  const bento = { id: 3, name: 'Bento', items: [] };
  serve((path, options) => {
    if (path === 'api/Meal' && options?.method) return bento;
    if (path === 'api/Meal/3/items') return { ...bento, items: [{ id: 8, foodId: 1, quantity: 1.5, unit: 'bowl', food: rice }] };
    return path === 'api/Food' ? { items: [rice], total: 1 } : undefined;
  });
  show(<SavedMeals />, { edit: 'new' });
  expect(screen.queryByText('Ingredients')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Meal name'), 'Bento');
  press('Save meal');
  fireEvent.changeText(await screen.findByLabelText('Find an ingredient'), 'rice');
  press('Search ingredients');
  fireEvent.changeText(screen.getByLabelText('Quantity for next add or update'), '1,5');
  fireEvent.press(await screen.findByRole('button', { name: 'Add Rice' }));
  expect(await screen.findByText('1.5 bowl')).toBeOnTheScreen();
  expect(sent('POST', 'api/Meal/3/items')[0][1].body).toEqual({ foodId: 1, quantity: 1.5, requestId: 'request-2' });
});

test('the meal form does not wait for the meal list, and opens again with the saved values', async () => {
  show(<><SearchFood /><SavedMeals /></>, { edit: '1' });
  fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
  await screen.findByRole('button', { name: mealRow });
  const egg = { id: 9, foodId: 1, quantity: 1, unit: 'bowl', food: rice };
  // The list never answers again.
  serve((path, options) => {
    if (path === 'api/Meal/1/items/9') return { ...meals[0], name: 'Egg rice', items: [{ ...egg, quantity: 2 }] };
    if (path === 'api/Meal/1' && options?.method) return { ...meals[0], name: 'Egg rice', items: [egg] };
    return path.startsWith('api/Meal') ? new Promise(() => undefined) : undefined;
  });
  fireEvent.changeText(await screen.findByLabelText('Meal name'), 'Egg rice');
  press('Save meal');
  expect(await screen.findByText('1 bowl')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save meal' })).toBeEnabled());
  expect(screen.getByRole('button', { name: 'Egg rice, Meal, 230 kcal' })).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Quantity for next add or update'), '2');
  press('Update quantity');
  expect(await screen.findByText('2 bowl')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save meal' })).toBeEnabled());
  screen.unmount();
  await settle();
  show(<SavedMeals />, { edit: '1' });
  expect(screen.getByLabelText('Meal name').props.value).toBe('Egg rice');
  expect(screen.getByText('2 bowl')).toBeOnTheScreen();
});

describe('after a lost reply', () => {
  const lose = (stored: () => void) => { stored(); throw new TypeError('Network request failed'); };

  test('a stored food is in the list', async () => {
    show(<><SearchFood /><MyFood /></>, { edit: 'new' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    await screen.findByRole('button', { name: riceRow });
    serve((path, options) => (options?.method && path === 'api/Food'
      ? lose(() => { foods = [...foods, { ...rice, id: 50, description: 'Onigiri' }]; }) : undefined));
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('Save food');
    expect(await screen.findByRole('button', { name: 'Onigiri, Akita, Food, 150 kcal' })).toBeOnTheScreen();
    expect(screen.getByText(foodCopy.en.form.saveUnknown)).toBeOnTheScreen();
  });

  test('a stored meal is in the list', async () => {
    show(<><SearchFood /><SavedMeals /></>, { edit: 'new' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    await screen.findByRole('button', { name: mealRow });
    serve((path, options) => (options?.method && path === 'api/Meal'
      ? lose(() => { meals = [...meals, { ...meals[0], id: 3, name: 'Bento' }]; }) : undefined));
    fireEvent.changeText(screen.getByLabelText('Meal name'), 'Bento');
    press('Save meal');
    expect(await screen.findByRole('button', { name: 'Bento, Meal, 230 kcal' })).toBeOnTheScreen();
  });

  test('a stored ingredient is in the meal before it can be added again', async () => {
    show(<SavedMeals />, { edit: '1' });
    serve((path, options) => {
      if (options?.method) lose(() => { meals = [{ ...meals[0], items: [{ id: 8, foodId: 1, quantity: 1.5, unit: 'bowl', food: rice }] }]; });
      return path === 'api/Food' ? { items: [rice], total: 1 } : undefined;
    });
    fireEvent.changeText(await screen.findByLabelText('Find an ingredient'), 'rice');
    press('Search ingredients');
    fireEvent.press(await screen.findByRole('button', { name: 'Add Rice' }));
    expect(await screen.findByText('1.5 bowl')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add Rice' })).toBeEnabled();
  });
});

describe('saving again after an unknown outcome', () => {
  const lost = () => { throw new TypeError('Network request failed'); };
  const bodies = (path: string) => sent('POST', path).map(([, options]) => options.body);
  const ids = (path: string) => bodies(path).map(({ requestId }) => requestId);
  const ready = (name: string) => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());

  test('an unchanged food goes with the same id, a changed one with another', async () => {
    serve((_, options) => (options?.method ? lost() : undefined));
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('Save food');
    await screen.findByText(foodCopy.en.form.saveUnknown);
    await ready('Save food');
    press('Save food');
    await waitFor(() => expect(sent('POST')).toHaveLength(2));
    expect(bodies('api/Food')[1]).toEqual(bodies('api/Food')[0]);
    await ready('Save food');
    fireEvent.changeText(screen.getByLabelText('Brand'), 'Akita');
    press('Save food');
    await waitFor(() => expect(ids('api/Food')).toEqual(['request-1', 'request-1', 'request-2']));
  });

  test('an edit has no id', async () => {
    show(<MyFood />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText('Food name'), 'Brown rice');
    press('Save food');
    await waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(sent('PUT')[0][1].body).not.toHaveProperty('requestId');
  });

  test('a meal goes with the same id and the photo that was sent before', async () => {
    mockProfile = { id: 1 };
    jest.mocked(pickImage).mockResolvedValue({ uri: 'file:///bento.jpg' } as never);
    let uploads = 0;
    jest.mocked(uploadImage).mockImplementation(async () => `https://images/${uploads += 1}.jpg`);
    serve((path, options) => (path === 'api/Meal' && options?.method ? lost() : undefined));
    show(<SavedMeals />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Meal name'), 'Bento');
    await act(async () => press('Choose meal photo'));
    press('Save meal');
    await screen.findByText(foodCopy.en.form.saveUnknown);
    await ready('Save meal');
    press('Save meal');
    await waitFor(() => expect(sent('POST')).toHaveLength(2));
    expect(bodies('api/Meal')).toEqual([1, 2].map(() => (
      { name: 'Bento', directions: '', imageUrl: 'https://images/1.jpg', requestId: 'request-1' })));
  });

  async function openIngredients(answer: (options: Options) => unknown) {
    let readable = false;
    serve((path, options) => {
      if (path === 'api/Meal/1/items') return answer(options!);
      if (path === 'api/Meal/1' && !readable) return lost();
      return path === 'api/Food' ? { items: [rice], total: 1 } : undefined;
    });
    client.setQueryData(['meals'], { items: meals });
    show(<SavedMeals />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText('Find an ingredient'), 'rice');
    press('Search ingredients');
    await screen.findByRole('button', { name: 'Add Rice' });
    return () => { readable = true; };
  }
  const add = async (count: number) => {
    await ready('Add Rice');
    press('Add Rice');
    await waitFor(() => expect(sent('POST')).toHaveLength(count));
    await ready('Add Rice');
  };
  const egg = { id: 9, foodId: 1, quantity: 1 };
  const second = { id: 10, foodId: 1, quantity: 1, unit: 'bowl', food: rice };

  test('an ingredient goes with the same id, and the meal is read again because the answer is the one of the first time', async () => {
    let fails = true;
    const readable = await openIngredients(() => (fails ? lost() : { ...meals[0], name: 'Old answer' }));
    await add(1);
    fails = false;
    readable();
    meals = [{ ...meals[0], items: [egg, second] }];
    await add(2);
    expect(await screen.findByText('1 bowl')).toBeOnTheScreen();
    await add(3);
    expect(ids('api/Meal/1/items')).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test('an ingredient that is on screen after all is not in the way of a second one', async () => {
    // As many as before: another one was removed on the web.
    const readable = await openIngredients(() => { meals = [{ ...meals[0], items: [second] }]; return lost(); });
    readable();
    await add(1);
    expect(await screen.findByText('1 bowl')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    await add(2);
    expect(ids('api/Meal/1/items')).toEqual(['request-1', 'request-2']);
  });

  test('another ingredient that was added on the web is not taken for this one', async () => {
    const tea = { id: 11, foodId: 5, quantity: 1, unit: 'cup', food: rice };
    const readable = await openIngredients(() => { meals = [{ ...meals[0], items: [egg, tea] }]; return lost(); });
    readable();
    await add(1);
    expect(await screen.findByText(foodCopy.en.meal.changeUnknown)).toBeOnTheScreen();
  });

  test('an ingredient that was removed since the first try is added again', async () => {
    let fails = true;
    const readable = await openIngredients(({ body }) => {
      if (fails) return lost();
      if (body?.requestId === 'request-1') return { ...meals[0], items: [egg, { ...second, id: 77 }] };
      meals = [{ ...meals[0], items: [egg, second] }];
      return meals[0];
    });
    await add(1);
    fails = false;
    readable();
    press('Add Rice');
    expect(await screen.findByText('1 bowl')).toBeOnTheScreen();
    expect(ids('api/Meal/1/items')).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test('a food that was deleted since the first try is made again', async () => {
    let fails = true;
    serve((path, options) => {
      if (options?.method && fails) return lost();
      if (path === 'api/Food/50' && ids('api/Food').length === 2) throw new ApiError(404, 'Not found');
      return undefined;
    });
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('Save food');
    await screen.findByText(foodCopy.en.form.saveUnknown);
    await ready('Save food');
    fails = false;
    press('Save food');
    await waitFor(() => expect(ids('api/Food')).toEqual(['request-1', 'request-1', 'request-2']));
  });

  test('a stored food is not called unsaved when the server fails while it is looked at again', async () => {
    let fails = true;
    serve((path, options) => {
      if (options?.method && fails) return lost();
      if (path === 'api/Food/50') throw new ApiError(500, 'Internal server error');
      return undefined;
    });
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('Save food');
    await screen.findByText(foodCopy.en.form.saveUnknown);
    await ready('Save food');
    fails = false;
    press('Save food');
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('api/Food/50'));
    await ready('Save food');
    expect(screen.getByText(foodCopy.en.form.saveUnknown)).toBeOnTheScreen();
    expect(screen.queryByText(todayCopy.en.saveFailed)).toBeNull();
  });

  test('adds an ingredient once for a double tap', async () => {
    await openIngredients(() => meals[0]);
    const button = screen.getByRole('button', { name: 'Add Rice' });
    await act(async () => { fireEvent.press(button); fireEvent.press(button); });
    expect(sent('POST')).toHaveLength(1);
  });

  test('copying the previous meal goes with the same id until it is answered', async () => {
    let fails = true;
    serve((path) => (path === 'api/Meal/copy-previous' && fails ? lost() : undefined));
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    await screen.findByRole('button', { name: mealRow });
    press('Copy Previous Meal');
    await screen.findByText(foodCopy.en.mine.copyUnknown);
    fails = false;
    await ready('Copy Previous Meal');
    press('Copy Previous Meal');
    await screen.findByText('Copied previous meal.');
    await ready('Copy Previous Meal');
    press('Copy Previous Meal');
    await waitFor(() => expect(ids('api/Meal/copy-previous')).toEqual(['request-1', 'request-1', 'request-2']));
  });

  test('a copy of the previous meal that is in the list already is not called a new one', async () => {
    let fails = true;
    serve((path, options) => {
      if (path !== 'api/Meal/copy-previous') return undefined;
      if (!fails && options?.body?.requestId === 'request-1') return { ...meals[0], id: 60 };
      if (!fails) return { ...meals[0], id: 61 };
      meals = [...meals, { ...meals[0], id: 60, name: 'Copy' }];
      return lost();
    });
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    await screen.findByRole('button', { name: mealRow });
    press('Copy Previous Meal');
    await screen.findByText(foodCopy.en.mine.copyUnknown);
    expect((await screen.findAllByRole('button', { name: /Copy(?! Previous)/ })).length).toBeGreaterThan(0);
    fails = false;
    await ready('Copy Previous Meal');
    press('Copy Previous Meal');
    expect(await screen.findByText(foodCopy.en.mine.copiedBefore)).toBeOnTheScreen();
    expect(screen.queryByText('Copied previous meal.')).toBeNull();
    meals = [...meals, { ...meals[0], id: 61, name: 'Copy two' }];
    await ready('Copy Previous Meal');
    press('Copy Previous Meal');
    expect(await screen.findByText('Copied previous meal.')).toBeOnTheScreen();
    expect(ids('api/Meal/copy-previous')).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test('says so when the server knows the id from something else', async () => {
    const reused = () => { throw new ApiError(409, 'Already used', 'common.errors.requestIdReused'); };
    serve((_, options) => (options?.method ? reused() : undefined));
    show(<MyFood />, { edit: 'new' });
    fireEvent.changeText(screen.getByLabelText('Food name'), 'Onigiri');
    press('Save food');
    expect(await screen.findByText(uiCopy.en.reused)).toBeOnTheScreen();
    screen.unmount();
    await openIngredients(reused);
    press('Add Rice');
    expect(await screen.findByText(uiCopy.en.reused)).toBeOnTheScreen();
    screen.unmount();
    serve((path) => (path === 'api/Meal/copy-previous' ? reused() : undefined));
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
    press('Copy Previous Meal');
    expect(await screen.findByText(uiCopy.en.reused)).toBeOnTheScreen();
  });
});
