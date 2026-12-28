import type { QueryClient } from '@tanstack/react-query';
import { ApiError, type ApiClient } from '../../lib/api-client';
import type { FoodDetails } from '../food/api';
import type { FoodNutrientFilters } from '../food/nutrient-filters';
import { localDateKey, nextDate } from '../../lib/local-date';

export const meals = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof meals)[number];
export const mealLabels: Record<Meal, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks',
};

type FoodLog = {
  id: number;
  calories?: number | string | null;
  foodName?: string | null;
  food?: { description?: string; brandName?: string };
  loggedMeal?: { name?: string };
  loggedRecipe?: { title?: string };
};

export type Diary = {
  date: string;
  targetCalories?: number;
  totalCalories: number;
  totalProtein?: number;
  totalCarbs?: number;
  totalFat?: number;
  totalSugarsG?: number;
  totalSodiumMg?: number;
  totalSaturatedFatG?: number;
  totalCholesterolMg?: number;
  totalDietaryFibersG?: number;
  totalPotassiumMg?: number;
  note?: string | null;
  isCompleted?: boolean;
  exercises?: { id: string; name: string; duration: number; caloriesBurned: number }[];
  waterLog?: { amountMl: number; targetMl: number };
  mealGroups?: { mealType: string; logs?: FoodLog[] }[];
};

type Macro = { current: number; target: number };

/** The limits of a day. Its warnings are English only, so the screens compare the numbers themselves. */
export type Dashboard = {
  date: string;
  calories: { target: number; consumed: number; remaining: number; burned: number };
  macros?: { protein: Macro; carbs: Macro; fat: Macro };
  exercise?: { minutes: number; caloriesBurned: number; workoutCount: number };
  healthNutrients?: { sodium: { current: number; max: number | null } };
};

export type FoodPage = { items: FoodDetails[]; total?: number };

type FoodLogInput = {
  foodId: number;
  date: Date;
  meal: Meal;
  quantity: number;
  servingSize: number;
};

export function createDiaryApi(api: ApiClient) {
  return {
    getDiary: (dateKey: string, signal?: AbortSignal) => api.request<Diary>(`api/Diary/${dateKey}`, signal && { signal }),
    getDashboard: (dateKey: string) => api.request<Dashboard>('api/dashboard/today', { query: { date: dateKey } }),
    async recentFoods(date: string, startDate = nextDate(date, -30)) {
      const { items } = await api.request<{ items: { food?: FoodDetails | null }[] }>('api/LogFood', {
        query: { startDate, endDate: date, page: 1, pageSize: 30 },
      });
      const recent = new Map<number, FoodDetails>();
      for (const item of items) {
        if (item.food && !recent.has(item.food.id)) recent.set(item.food.id, item.food);
        if (recent.size === 5) break;
      }
      return [...recent.values()];
    },
    searchFoods: (query: string, page: number, filters?: FoodNutrientFilters) => api.request<FoodPage>('api/Food', {
      query: {
        search: query || undefined, includeAll: true, page, pageSize: 20,
        nutrientFilters: filters && JSON.stringify(filters),
      },
    }),
    logFood: (input: FoodLogInput) => api.request<void>('api/LogFood', {
      method: 'POST',
      body: {
        foodId: input.foodId,
        meal: input.meal,
        type: 'regular',
        numberOfServings: input.quantity,
        servingSize: input.servingSize,
        loggedOn: localDateKey(input.date),
        LoggedAt: input.date.toISOString(),
      },
    }),
    updateNote: (date: Date, note: string | null) => api.request<void>('api/Diary/note', {
      method: 'PUT', body: { date: localDateKey(date), note },
    }),
    /** An entry that is already gone counts as deleted: the reply to an earlier try may have been lost. */
    removeEntry: (id: number) => api.request<void>(`api/LogFood/${id}`, { method: 'DELETE' }).catch((error: unknown) => {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }),
  };
}

export function entryName(log: FoodLog, unnamed = 'Food') {
  return log.food?.description?.trim() || log.foodName?.trim() || log.food?.brandName ||
    log.loggedMeal?.name || log.loggedRecipe?.title || unnamed;
}

export function entriesForMeal(diary: Diary, meal: Meal) {
  const mealTypes = meal === 'snack' ? ['snack', 'snacks'] : [meal];
  return (diary.mealGroups ?? [])
    .filter((group) => mealTypes.includes(group.mealType.toLowerCase()))
    .flatMap((group) => group.logs ?? []);
}

/** The value as a number, or undefined when there is none. */
export function known(value: number | string | null | undefined) {
  return value == null || !Number.isFinite(Number(value)) ? undefined : Number(value);
}

/**
 * What was eaten. The server stores a missing amount as 0, so with food logged a day without any salt,
 * or with energy but no protein, fat or carbs at all, is not known rather than 0.
 */
export function knownTotals(diary: Diary) {
  const calories = known(diary.totalCalories);
  const sodiumMg = known(diary.totalSodiumMg);
  const macros = { protein: known(diary.totalProtein), fat: known(diary.totalFat), carbs: known(diary.totalCarbs) };
  const ate = meals.some((meal) => entriesForMeal(diary, meal).length > 0);
  const noMacros = ate && Boolean(calories) && !macros.protein && !macros.fat && !macros.carbs;
  return {
    calories,
    sodiumMg: ate && !sodiumMg ? undefined : sodiumMg,
    ...(noMacros ? { protein: undefined, fat: undefined, carbs: undefined } : macros),
  };
}

export async function refreshDiaryViews(queryClient: QueryClient, dateKey: string) {
  // Refresh the advice in the background so it does not delay a saved log.
  void queryClient.invalidateQueries({ queryKey: ['advice'] });

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['diary', dateKey] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard', dateKey] }),
    queryClient.invalidateQueries({ queryKey: ['nutrition'] }),
    queryClient.invalidateQueries({ queryKey: ['progress', 'trends'] }),
    queryClient.invalidateQueries({ queryKey: ['recent-foods'] }),
  ]);
}

export async function logFoodAndRefresh(api: ReturnType<typeof createDiaryApi>, queryClient: QueryClient, input: FoodLogInput) {
  await api.logFood(input);
  await refreshDiaryViews(queryClient, localDateKey(input.date));
}
