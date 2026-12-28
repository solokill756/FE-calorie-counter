import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import MyFood from '../../../app/food/my';
import SearchFood from '../../../app/food/search';
import SavedMeals from '../../../app/meals';
import { ApiError } from '../../../lib/api-client';

type Options = { method?: string; body?: Record<string, unknown>; query?: Record<string, unknown> };
const mockRequest = jest.fn();
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  Stack: { Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) => options.headerRight?.() ?? null },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: null }) }));
jest.mock('../warning-dialog', () => ({ confirmNutritionLog: jest.fn().mockResolvedValue(true) }));

const rice = { id: 1, description: 'Rice', brandName: 'Akita', calories: 150, servingSize: 1, servingUnit: 'bowl',
  servingsPerContainer: 1, proteinG: 2.5, sodiumMg: 435, sugarsG: null, potassiumMg: null };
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
      if (path.startsWith('api/Food')) foods = [...foods.filter((food) => food.id !== item.id), item];
      return item;
    }
    if (path === 'api/Food') return { items: options?.query?.mineOnly ? [...foods] : [] };
    if (path === 'api/Meal') return { items: [...meals] };
    if (path === 'api/LogFood') return { items: [] };
    return foods.find((item) => item.id === id);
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

beforeEach(() => {
  jest.clearAllMocks();
  foods = [rice, { id: 2, description: 'Miso soup', servingSize: 1, servingUnit: 'cup' }];
  meals = [{ id: 1, name: 'Rice and egg', items: [{ id: 9, foodId: 1, quantity: 1 }], nutritionSummary: { calories: 230 } }];
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false, staleTime: 15_000 }, mutations: { gcTime: Infinity } } });
  serve();
});

describe('the Mine tab', () => {
  async function openMine() {
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('tab', { name: 'Mine' }));
    await screen.findByRole('button', { name: 'Rice, Food' });
    await screen.findByRole('button', { name: 'Rice and egg, Meal' });
  }
  /** Presses Delete in the last dialog. */
  function confirm() {
    const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
    act(() => buttons?.find(({ text }) => text === 'Delete')?.onPress?.());
  }
  // Counted: printing the element for each failed try is too slow for waitFor.
  const riceGone = () => waitFor(() => expect(screen.queryAllByRole('button', { name: 'Rice, Food' }).length).toBe(0));
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(() => undefined); });

  test('has two tabs, and lists foods and saved meals together with a label for each kind', async () => {
    await openMine();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getAllByText('Food')).toHaveLength(2);
    expect(screen.getAllByText('Meal')).toHaveLength(1);
  });

  test('searches foods, brands and meals with one box', async () => {
    await openMine();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'RICE');
    expect(screen.getByRole('button', { name: 'Rice, Food' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Rice and egg, Meal' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Miso soup, Food' })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'akita');
    expect(screen.getByRole('button', { name: 'Rice, Food' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Rice and egg, Meal' })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'pizza');
    expect(screen.getByText('No results found')).toBeOnTheScreen();
  });

  test('shows unknown numbers as a dash', async () => {
    await openMine();
    expect(screen.getByText('C: — • P: 2.5g • F: —')).toBeOnTheScreen();
    expect(screen.getByText('1 cup  —')).toBeOnTheScreen();
  });

  test('opens the forms to create and edit', async () => {
    await openMine();
    press('Create a Food');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/food/my', params: { edit: 'new' } });
    press('Edit food: Rice');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/food/my', params: { edit: '1' } });
    press('Create a Meal');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/meals', params: { date: '2026-11-21', meal: 'lunch', edit: 'new' } });
    press('Edit meal: Rice and egg');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/meals', params: { date: '2026-11-21', meal: 'lunch', edit: '1' } });
  });

  test('logs a food once when + is tapped twice, and a meal by portions', async () => {
    await openMine();
    const add = screen.getByRole('button', { name: 'Add Rice' });
    await act(async () => { fireEvent.press(add); fireEvent.press(add); });
    expect(await screen.findByText('Added Rice to Lunch.')).toBeOnTheScreen();
    expect(sent('POST', 'api/LogFood')).toHaveLength(1);
    expect(sent('POST', 'api/LogFood')[0][1].body).toMatchObject({ foodId: 1, meal: 'lunch', loggedOn: '2026-11-21' });

    press('Add Rice and egg');
    fireEvent.changeText(screen.getByLabelText('Number of portions'), '1,5');
    press('Add to diary');
    expect(await screen.findByText('Added Rice and egg to Lunch.')).toBeOnTheScreen();
    expect(sent('POST', 'api/LogFood')[1][1].body).toMatchObject({ mealId: 1, numberOfServings: 1.5, calories: 345 });
  });

  test('deletes the food and not the meal with the same number, while a search is typed', async () => {
    await openMine();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'rice');
    press('Delete food: Rice');
    expect(sent('DELETE')).toHaveLength(0);
    confirm();
    await riceGone();
    expect(sent('DELETE').map(([path]) => path)).toEqual(['api/Food/1']);
    expect(screen.getByRole('button', { name: 'Rice and egg, Meal' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Search my foods and meals').props.value).toBe('rice');
    press('Delete meal: Rice and egg');
    confirm();
    expect(await screen.findByText('No results found')).toBeOnTheScreen();
    expect(sent('DELETE')).toHaveLength(2);
  });

  test('sends one delete when it is confirmed twice', async () => {
    await openMine();
    press('Delete food: Rice');
    const buttons = jest.mocked(Alert.alert).mock.calls[0][2];
    await act(async () => { buttons?.[1].onPress?.(); buttons?.[1].onPress?.(); });
    await riceGone();
    expect(sent('DELETE')).toHaveLength(1);
  });

  test('treats a food that is already gone as deleted', async () => {
    await openMine();
    serve((_, options) => { if (options?.method === 'DELETE') { foods = foods.slice(1); throw new ApiError(404, 'Food not found'); } });
    press('Delete food: Rice');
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
    press('Delete food: Rice');
    confirm();
    await riceGone();
    await act(async () => late[0]({ items: [rice] }));
    fireEvent.press(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() => expect(late).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Rice' })).toBeNull();
    await act(async () => late[1]({ items: [] }));
  });

  test('offline, a failed delete keeps the food and can be tried again', async () => {
    await openMine();
    serve(() => { throw new Error('Network request failed'); });
    press('Delete food: Rice');
    confirm();
    expect(await screen.findByText('Network request failed')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Rice, Food' })).toBeOnTheScreen();
    serve();
    press('Delete food: Rice');
    confirm();
    await riceGone();
  });

  test('one list failing still shows the other, without saying nothing is saved', async () => {
    serve((path) => { if (path === 'api/Meal') throw new Error('Network request failed'); });
    show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
    fireEvent.press(screen.getByRole('tab', { name: 'Mine' }));
    expect(await screen.findByRole('button', { name: 'Rice, Food' })).toBeOnTheScreen();
    expect(await screen.findByText('Network request failed')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), 'pizza');
    expect(screen.queryByText('No results found')).toBeNull();
    serve();
    fireEvent.changeText(screen.getByLabelText('Search my foods and meals'), '');
    press('Try again');
    expect(await screen.findByRole('button', { name: 'Rice and egg, Meal' })).toBeOnTheScreen();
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
    for (const label of ['Calories (kcal)', 'Protein (g)', 'Fat (g)', 'Carbs (g)', 'Salt (g)', 'Sugars (g)', 'Saturated fat (g)', 'Fiber (g)']) {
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
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '4,5');
    fireEvent.changeText(screen.getByLabelText('Salt (g)'), '1,1');
    fireEvent.changeText(screen.getByLabelText('Sugars (g)'), '0');
    press('More nutrients');
    fireEvent.changeText(screen.getByLabelText('Potassium (mg)'), '80');
    press('Fewer nutrients');
    expect(await savedBody('POST')).toEqual({
      description: 'Onigiri', category: 'Onigiri', brandName: '', servingSize: 1, servingUnit: 'serving', servingsPerContainer: 1,
      proteinG: 4.5, sodiumMg: 433, sugarsG: 0, potassiumMg: 80,
    });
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
    expect(await screen.findByText('Network request failed')).toBeOnTheScreen();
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
    expect(screen.getByLabelText('Sugars (g)').props.value).toBe('');
    fireEvent.changeText(screen.getByLabelText('Protein (g)'), '3');
    expect(await savedBody('PUT')).toEqual({
      description: 'Rice', category: 'Rice', brandName: 'Akita', servingSize: 1, servingUnit: 'bowl', servingsPerContainer: 1, proteinG: 3,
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

  test('says so when the food cannot be loaded', async () => {
    serve(() => { throw new Error('Network request failed'); });
    show(<MyFood />, { edit: '1' });
    expect(await screen.findByText('Network request failed')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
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
