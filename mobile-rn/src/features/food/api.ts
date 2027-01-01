import type { QueryClient } from '@tanstack/react-query';
import type { ApiClient } from '../../lib/api-client';
import { parseLocalDate } from '../../lib/local-date';
import type { Meal } from '../diary/api';

type QuickAdd = {
  calories: number; proteinG?: number; totalCarbohydratesG?: number; totalFatG?: number;
  sodiumMg?: number; foodName?: string;
};
export type FoodDetails = {
  id: number;
  description: string;
  brandName?: string;
  category?: string;
  servingUnit?: string;
  servingSize?: number;
  servingsPerContainer?: number;
  source?: string | null;
} & Partial<Record<string, string | number | null>>;
type FoodInput = Omit<FoodDetails, 'id'> & { category: string };
type MealInput = { name: string; directions?: string; imageUrl?: string };

const mealNutrients = {
  calories: 'calories', totalCarbohydratesG: 'carbs', proteinG: 'protein', totalFatG: 'fat',
  sodiumMg: 'sodium', dietaryFibersG: 'fiber', sugarsG: 'sugar', saturatedFatG: 'saturatedFat',
  cholesterolMg: 'cholesterol', potassiumMg: 'potassium', calciumMg: 'calcium', ironMg: 'iron',
  magnesiumMg: 'magnesium', phosphorusMg: 'phosphorus', zincMg: 'zinc', vitaminAUg: 'vitaminA',
  vitaminCMg: 'vitaminC', vitaminDUg: 'vitaminD', vitaminEMg: 'vitaminE', vitaminKUg: 'vitaminK',
  vitaminB6Mg: 'vitaminB6', vitaminB12Ug: 'vitaminB12', folateDfeUg: 'folateDfe',
} as const;

type MealNutrition = Partial<Record<(typeof mealNutrients)[keyof typeof mealNutrients], number | null>> & {
  /** The figures that one of its foods does not have. They are the sum of what is known. */
  incompleteNutrients?: string[];
};

export type SavedMeal = {
  id: number;
  name: string;
  directions?: string | null;
  imageUrl?: string | null;
  items: { id: number; foodId: number; quantity: number; unit?: string; food?: FoodDetails | null }[];
  nutritionSummary?: MealNutrition;
};

/** What is not known of the meal is left out. */
export function scaledMealNutrients({ nutritionSummary: summary }: SavedMeal, quantity: number) {
  return Object.fromEntries(Object.entries(mealNutrients).flatMap(([field, key]) => {
    const value = summary?.[key];
    return value == null || (!value && summary?.incompleteNutrients?.includes(key)) ? [] : [[field, value * quantity]];
  }));
}

export function foodTitle(food: FoodDetails) {
  return [food.description, food.brandName].filter(Boolean).join(', ');
}

/** The server gives at most 100 items at a time. */
async function allPages<T extends { id: number }>(load: (page: number) => Promise<{ items: T[]; total?: number }>) {
  // By id, because an item can move to the next page while the pages are read.
  const found = new Map<number, T>();
  for (let page = 1; ; page += 1) {
    const before = found.size;
    const { items, total = 0 } = await load(page);
    for (const item of items) found.set(item.id, item);
    if (found.size === before || found.size >= total) return { items: [...found.values()] };
  }
}

/** After a food or a saved meal was created, changed or deleted. The next meal may be made of such a food. */
export async function refreshFoods(client: QueryClient) {
  const keys = [['foods'], ['meals'], ['recent-foods'], ['meal-suggestion']];
  // A list asked for before the change must not arrive after it.
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  for (const queryKey of keys) void client.invalidateQueries({ queryKey });
}

export function createFoodApi(api: ApiClient) {
  return {
    getFood: (id: number) => api.request<FoodDetails>(`api/Food/${id}`),
    listMyFoods: () => allPages((page) => api.request<{ items: FoodDetails[]; total?: number }>('api/Food', {
      query: { mineOnly: true, page, pageSize: 100, includeAll: true },
    })),
    /** A new one can have a request id, of which the server makes one food only. The same goes for the others below. */
    saveFood: (body: FoodInput & { requestId?: string }, id?: number) => api.request<FoodDetails>(id ? `api/Food/${id}` : 'api/Food', {
      method: id ? 'PUT' : 'POST', body,
    }),
    deleteFood: (id: number) => api.request<void>(`api/Food/${id}`, { method: 'DELETE' }),
    listMeals: () => allPages((page) => api.request<{ items: SavedMeal[]; total?: number }>('api/Meal', {
      query: { page, pageSize: 100 },
    })),
    copyPreviousMeal: (name: string, requestId?: string) => api.request<SavedMeal>('api/Meal/copy-previous', {
      method: 'POST', body: { name, requestId },
    }),
    getMeal: (id: number) => api.request<SavedMeal>(`api/Meal/${id}`),
    saveMeal: (body: MealInput & { requestId?: string }, id?: number) =>
      api.request<SavedMeal>(id ? `api/Meal/${id}` : 'api/Meal', { method: id ? 'PUT' : 'POST', body }),
    deleteMeal: (id: number) => api.request<void>(`api/Meal/${id}`, { method: 'DELETE' }),
    addMealItem: (id: number, foodId: number, quantity: number, requestId?: string) =>
      api.request<SavedMeal>(`api/Meal/${id}/items`, { method: 'POST', body: { foodId, quantity, requestId } }),
    updateMealItem: (id: number, itemId: number, quantity: number) =>
      api.request<SavedMeal>(`api/Meal/${id}/items/${itemId}`, { method: 'PUT', body: { quantity } }),
    removeMealItem: (id: number, itemId: number) =>
      api.request<SavedMeal>(`api/Meal/${id}/items/${itemId}`, { method: 'DELETE' }),
    /** `at` has the time of now unless it is given, which a repeat needs to be the same. */
    quickAdd: (date: string, meal: Meal, input: QuickAdd, requestId?: string, at = parseLocalDate(date)) =>
      api.request<{ id: number }>('api/LogFood', { method: 'POST', body: {
        ...input, loggedOn: date, LoggedAt: at?.toISOString(), meal, type: 'quickAdd', requestId,
      } }),
    logMeal: (date: string, meal: Meal, value: SavedMeal, quantity: number, requestId?: string, at = parseLocalDate(date)) =>
      api.request<{ id: number }>('api/LogFood', { method: 'POST', body: {
        mealId: value.id, meal, loggedOn: date, LoggedAt: at?.toISOString(),
        foodName: value.name, type: 'regular', numberOfServings: quantity, servingSize: 1, unit: 'meal',
        ...scaledMealNutrients(value, quantity), requestId,
      } }),
  };
}
