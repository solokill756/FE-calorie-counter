// As the server has them, in `src/food-labels`.
export type AllergenKey = 'shrimp' | 'crab' | 'walnut' | 'wheat' | 'buckwheat' | 'egg' | 'milk' | 'peanut'
  | 'cashew' | 'soy' | 'sesame' | 'fish' | 'mollusc' | 'barley_rye' | 'other_nut';

export type AllergenHit = { key: AllergenKey; evidence: string; level: 'contains' | 'may_contain' };

export type AllergyStatus = 'contains' | 'may_contain' | 'not_seen' | 'unchecked';

export type AllergyCheck = {
  /** What the person declared, as it is stored. */
  label: string;
  status: AllergyStatus;
  hits: AllergenHit[];
  /** Japan does not require at least one allergen of the group to be on a label. */
  optionalOnLabels: boolean;
  cashewNote: boolean;
};

export type LabelBasis = {
  kind: 'package' | 'serving' | '100g' | '100ml';
  servingAmount: number | null;
  servingsPerPackage: number | null;
  packageAmount: number | null;
  amountUnit: 'g' | 'ml' | null;
};

/** A shop prints these itself, so another shop may use the same one for another product. */
export const isStoreCode = (barcode: string | null) => barcode?.length === 13 && barcode.startsWith('2');

export type LabelNutrients = Record<
  'calories' | 'proteinG' | 'fatG' | 'carbsG' | 'saltG' | 'sugarsG' | 'fiberG' | 'saturatedFatG', number | null>;

export type ShopItemRole = 'starch' | 'protein' | 'vegetable' | 'fruit_dairy' | 'soup' | 'full_meal';
/** The staple in it. */
export type ShopItemStyle = 'rice' | 'bread' | 'noodle' | 'other';

/** What the food is in a meal. It is only used to suggest meals. */
export type FoodKind = { role: ShopItemRole; style: ShopItemStyle; hasVegetables: boolean };
/** `none`: the person does not want it suggested. The AI never says so. */
export type SavedKind = Omit<FoodKind, 'role'> & { role: ShopItemRole | 'none'; by: 'ai' | 'person' };

export type LabelReading = {
  nameJa: string; nameVi: string; nameEn: string; brand: string;
  basis: LabelBasis;
  /** `null`: not on the label, or not readable. */
  nutrients: LabelNutrients;
  estimated: boolean;
  ingredientsJa: string; ingredientsVi: string; ingredientsEn: string;
  allergens: AllergenHit[];
  ingredientsComplete: boolean;
  /** The guess of the AI. `null`: it was not sure. An older server leaves it out. */
  kind?: FoodKind | null;
};

export type SaveLabelInput = Omit<LabelReading, 'kind'> & {
  /** The person saw the whole box of ingredients in the photo. */
  ingredientsConfirmed: boolean;
  barcode: string | null;
  source: 'ai' | 'manual';
  /** Left out, the stored one stays. `null`: not answered. */
  kind?: SavedKind | null;
};

/** One serving is what the numbers of the label are given for. */
export type PortionInfo = {
  servingSize: number;
  servingUnit: 'package' | 'serving' | 'g' | 'ml';
  servingsPerPackage: number | null;
  amountPerServing: number | null;
  amountUnit: 'g' | 'ml' | null;
};

export type LabelView = SaveLabelInput & {
  foodId: number;
  scannedAt: string;
  /** False when another person scanned it. */
  owned: boolean;
  portion: PortionInfo;
  allergyChecks: AllergyCheck[];
};
