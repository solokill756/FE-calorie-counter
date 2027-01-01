export type MainMeal = 'breakfast' | 'lunch' | 'dinner';

export type MealTotals = { calories: number; proteinG: number; saltG: number; saturatedFatG: number | null };

/** The answer of `GET api/MealSuggestion`. */
export type MealSuggestionResponse =
  | { state: 'off' }
  | { state: 'ineligible'; reason: 'under_18' | 'age_unknown' | 'condition' | 'allergy' }
  | { state: 'done_today' }
  | { state: 'none'; meal: MainMeal }
  | {
      state: 'meal'; id: number; dateKey: string; meal: MainMeal;
      /** 1 to 10 meals. */
      options: {
        key: string;
        items: { code: string; foodId: number; name: string; nameJa: string; portion: string; servings: 1 | 2; scanned: boolean }[];
        totals: MealTotals; reason: string; reasonBy: 'app' | 'ai';
      }[];
      selectedKey: string;
      notes: { saltUnknown: boolean; saturatedFatUnknown: boolean; checkLabels: boolean };
      ai: { enabled: boolean; consent: boolean | null; canAsk: boolean };
    };

export type MealView = Extract<MealSuggestionResponse, { state: 'meal' }>;
export type SuggestedMeal = MealView['options'][number];
export type SuggestedItem = SuggestedMeal['items'][number];
