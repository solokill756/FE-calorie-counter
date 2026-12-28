export const nutrientFields = [
  ['calories', 'totalCalories', 'Calories', 'kcal'],
  ['totalCarbohydratesG', 'totalCarbs', 'Carbs', 'g'],
  ['proteinG', 'totalProtein', 'Protein', 'g'],
  ['totalFatG', 'totalFat', 'Fat', 'g'],
  ['sodiumMg', 'totalSodiumMg', 'Sodium', 'mg'],
  ['dietaryFibersG', 'totalDietaryFibersG', 'Fiber', 'g'],
  ['sugarsG', 'totalSugarsG', 'Sugars', 'g'],
  ['saturatedFatG', 'totalSaturatedFatG', 'Saturated fat', 'g'],
  ['cholesterolMg', 'totalCholesterolMg', 'Cholesterol', 'mg'],
  ['potassiumMg', 'totalPotassiumMg', 'Potassium', 'mg'],
  ['calciumMg', 'totalCalciumMg', 'Calcium', 'mg'],
  ['ironMg', 'totalIronMg', 'Iron', 'mg'],
  ['magnesiumMg', 'totalMagnesiumMg', 'Magnesium', 'mg'],
  ['phosphorusMg', 'totalPhosphorusMg', 'Phosphorus', 'mg'],
  ['zincMg', 'totalZincMg', 'Zinc', 'mg'],
  ['vitaminAUg', 'totalVitaminAUg', 'Vitamin A', 'mcg'],
  ['vitaminCMg', 'totalVitaminCMg', 'Vitamin C', 'mg'],
  ['vitaminDUg', 'totalVitaminDUg', 'Vitamin D', 'mcg'],
  ['vitaminEMg', 'totalVitaminEMg', 'Vitamin E', 'mg'],
  ['vitaminKUg', 'totalVitaminKUg', 'Vitamin K', 'mcg'],
  ['vitaminB6Mg', 'totalVitaminB6Mg', 'Vitamin B6', 'mg'],
  ['vitaminB12Ug', 'totalVitaminB12Ug', 'Vitamin B12', 'mcg'],
  ['folateDfeUg', 'totalFolateDfeUg', 'Folate DFE', 'mcg'],
] as const;

export type NutrientKey = (typeof nutrientFields)[number][0];

/** Shown first wherever nutrients are read or typed; the rest wait behind a button. */
export const mainNutrients: readonly NutrientKey[] = [
  'calories', 'proteinG', 'totalFatG', 'totalCarbohydratesG', 'sodiumMg', 'sugarsG', 'saturatedFatG', 'dietaryFibersG',
];
export const mainNutrientFields = mainNutrients.flatMap((main) => nutrientFields.filter(([key]) => key === main));
export const otherNutrientFields = nutrientFields.filter(([key]) => !mainNutrients.includes(key));
