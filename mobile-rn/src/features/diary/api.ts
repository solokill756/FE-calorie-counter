import type { QueryClient } from '@tanstack/react-query';
import { ApiError, type ApiClient } from '../../lib/api-client';
import type { FoodDetails } from '../food/api';
import type { FoodNutrientFilters } from '../food/nutrient-filters';
import { fromJapaneseTables } from '../food/source';
import type { Additions } from '../food/warnings';
import { nutrientFields } from '../nutrition/fields';
import { saltG } from '../nutrition/salt';
import { localDateKey, nextDate } from '../../lib/local-date';

export const meals = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof meals)[number];
export const mealLabels: Record<Meal, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks',
};

/** Food that is eaten as it is, or what is still to be cooked or seasoned with. `all` has what is ready to eat first. */
export const foodKinds = ['all', 'ready', 'ingredient'] as const;
export type FoodKind = (typeof foodKinds)[number];

export type LoggedFood = {
  id: number;
  calories?: number | string | null;
  sodiumMg?: number | string | null;
  numberOfServings?: number | string | null;
  /** None for a quick entry. */
  servingSize?: number | string | null;
  unit?: string | null;
  foodId?: number | null;
  mealId?: number | null;
  recipeId?: number | null;
  foodName?: string | null;
  food?: { description?: string; brandName?: string; source?: string | null };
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
  mealGroups?: { mealType: string; logs?: LoggedFood[] }[];
  /** Instead of the meals, in a report over several days. */
  itemCount?: number;
  /** The totals in which a food had no figure, so the real amount may be higher. An older server does not tell. */
  incompleteNutrients?: string[];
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

export type EntryChanges = { meal?: Meal; numberOfServings?: number; servingSize?: number };

/** A food eaten lately, as it was logged the last time. */
export type RecentEntry = {
  id: number;
  name: string;
  calories?: number;
  saltG?: number;
  amount: { servings: number; size?: number; unit?: string };
  nutrients: Additions;
  /** `entryKey`: a copy of this entry has another id but the same key. */
  key: string;
};

const RECENT_FOODS = 20;
const RECENT_PAGE = 100;
/** The name the server gives to a quick entry without one. */
const UNNAMED_ENTRY = 'Quick add';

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
    /** Different foods of the last 30 days, the newest first. */
    async recentEntries(date: string): Promise<RecentEntry[]> {
      const recent = new Map<string, RecentEntry>();
      for (let page = 1; ; page += 1) {
        const { items, total = 0 } = await api.request<{ items: LoggedFood[]; total?: number }>('api/LogFood', {
          query: { startDate: nextDate(date, -30), endDate: date, page, pageSize: RECENT_PAGE, includeQuickAdd: true },
        });
        for (const log of items) {
          const food = foodOf(log);
          if (!recent.has(food)) recent.set(food, recentEntry(log));
          if (recent.size === RECENT_FOODS) return [...recent.values()];
        }
        if (!items.length || page * RECENT_PAGE >= total) return [...recent.values()];
      }
    },
    updateEntry: (id: number, changes: EntryChanges) =>
      api.request<LoggedFood>(`api/LogFood/${id}`, { method: 'PATCH', body: changes }),
    /** The server runs each `requestId` once; a repeat changes nothing. */
    copyEntries: ({ ids, date, meal, requestId }: { ids: number[]; date: string; meal?: Meal; requestId: string }) =>
      api.request<{ ids: number[] }>('api/LogFood/copy', { method: 'POST', body: { ids, loggedOn: date, meal, requestId } }),
    searchFoods: (query: string, page: number, filters?: FoodNutrientFilters, kind?: FoodKind) => api.request<FoodPage>('api/Food', {
      query: {
        search: query || undefined, includeAll: true, page, pageSize: 20,
        nutrientFilters: filters && JSON.stringify(filters), kind,
      },
    }),
    logFood: (input: FoodLogInput & { requestId?: string }) => api.request<{ id: number }>('api/LogFood', {
      method: 'POST',
      body: {
        foodId: input.foodId,
        meal: input.meal,
        type: 'regular',
        numberOfServings: input.quantity,
        servingSize: input.servingSize,
        loggedOn: localDateKey(input.date),
        LoggedAt: input.date.toISOString(),
        requestId: input.requestId,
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

export function entryName(log: LoggedFood, unnamed = 'Food') {
  const name = log.foodName?.trim();
  return log.food?.description?.trim() || (name !== UNNAMED_ENTRY && name) || log.food?.brandName ||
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
 * The salt of a food or an entry when it is known. The server stores a missing amount as 0, so a 0 counts only for a food
 * whose `source` says that it was measured. A trace is known too, although it reads as 0.0.
 */
export function knownSaltG(sodiumMg: number | string | null | undefined, source?: string | null) {
  const sodium = known(sodiumMg);
  return sodium || (sodium === 0 && fromJapaneseTables(source)) ? saltG(sodium) : undefined;
}

function foodOf(log: LoggedFood) {
  if (log.foodId) return `food ${log.foodId}`;
  if (log.mealId) return `meal ${log.mealId}`;
  if (log.recipeId) return `recipe ${log.recipeId}`;
  const name = entryName(log, '').toLowerCase();
  return name ? `quick ${name}` : `quick, ${log.calories} kcal`;
}

/** The same for a copy of an entry: the food, its amount and its energy. */
export function entryKey(log: LoggedFood) {
  return [foodOf(log), log.numberOfServings, log.servingSize, log.calories].join(' · ');
}

/** What entries hold together; `share` for only a part of it. */
export function nutrientsOf(logs: LoggedFood[], share = 1): Additions {
  return Object.fromEntries(nutrientFields.map(([key]) =>
    [key, share * logs.reduce((sum, log) => sum + (Number((log as Record<string, unknown>)[key]) || 0), 0)]));
}

function recentEntry(log: LoggedFood): RecentEntry {
  return {
    id: log.id,
    name: entryName(log, ''),
    calories: known(log.calories),
    saltG: knownSaltG(log.sodiumMg, log.food?.source),
    amount: { servings: known(log.numberOfServings) ?? 1, size: known(log.servingSize), unit: log.unit ?? undefined },
    nutrients: nutrientsOf([log]),
    key: entryKey(log),
  };
}

/** The server keeps two decimals. */
export function hundredths(value: number) {
  return Math.round(value * 100) / 100;
}

/** Servings times serving size; a quick entry has only servings. 0 when it is not known, then it cannot be changed. */
export function entryAmount(entry: LoggedFood) {
  return (known(entry.numberOfServings) ?? 0) * (entry.servingSize == null ? 1 : known(entry.servingSize) ?? 0);
}

/** How many times the amount of the entry another amount is, as the server rounds it. */
export function amountFactor(entry: LoggedFood, servings: number, size?: number) {
  return hundredths(servings) * (size === undefined ? 1 : hundredths(size)) / entryAmount(entry);
}

/** Energy and sodium for another amount, with the steps and rounding of the server (`rescale` in log-food.service.ts). */
export function rescaled(entry: LoggedFood, servings: number, size?: number) {
  const factor = amountFactor(entry, servings, size);
  const scale = (value: LoggedFood['calories']) => {
    const number = known(value);
    return number === undefined ? undefined : hundredths(number * factor);
  };
  return { calories: scale(entry.calories), sodiumMg: scale(entry.sodiumMg) };
}

/** Whether food was logged. */
export function hasFood(diary: Pick<Diary, 'itemCount' | 'mealGroups'>) {
  return Boolean(diary.itemCount) || Boolean(diary.mealGroups?.some(({ logs }) => logs?.length));
}

/**
 * What was eaten. The server stores a missing amount as 0, so with food logged a day without any salt,
 * or with energy but no protein, fat or carbs at all, is not known rather than 0.
 */
export function knownTotals(diary: Diary) {
  const calories = known(diary.totalCalories);
  const sodiumMg = known(diary.totalSodiumMg);
  const macros = { protein: known(diary.totalProtein), fat: known(diary.totalFat), carbs: known(diary.totalCarbs) };
  const ate = hasFood(diary);
  const noMacros = ate && Boolean(calories) && !macros.protein && !macros.fat && !macros.carbs;
  return {
    calories,
    sodiumMg: ate && !sodiumMg ? undefined : sodiumMg,
    ...(noMacros ? { protein: undefined, fat: undefined, carbs: undefined } : macros),
  };
}

export async function refreshDiaryViews(queryClient: QueryClient, dateKey: string) {
  // Refresh the advice and the meal suggestion in the background so they do not delay a saved log.
  void queryClient.invalidateQueries({ queryKey: ['advice'] });
  void queryClient.invalidateQueries({ queryKey: ['meal-suggestion'] });

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['diary', dateKey] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard', dateKey] }),
    queryClient.invalidateQueries({ queryKey: ['nutrition'] }),
    queryClient.invalidateQueries({ queryKey: ['progress', 'trends'] }),
    queryClient.invalidateQueries({ queryKey: ['recent-foods'] }),
  ]);
}
