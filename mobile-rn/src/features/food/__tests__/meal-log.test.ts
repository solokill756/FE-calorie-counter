import { createFoodApi, scaledMealNutrients } from '../api';

test('logs quick calories for the selected meal and date', async () => {
  const request = jest.fn();
  await createFoodApi({ request }).quickAdd('2026-11-21', 'lunch', { calories: 250, proteinG: 14 });
  expect(request).toHaveBeenCalledWith('api/LogFood', {
    method: 'POST',
    body: expect.objectContaining({ loggedOn: '2026-11-21', meal: 'lunch', type: 'quickAdd', calories: 250, proteinG: 14 }),
  });
});

test('leaves out what is not known of a saved meal, instead of sending 0', async () => {
  const request = jest.fn();
  const meal = { id: 3, name: 'Bento', items: [], nutritionSummary: {
    calories: 500, protein: 20, sugar: 4, saturatedFat: 0, fiber: 0, cholesterol: null, incompleteNutrients: ['sugar', 'saturatedFat'],
  } };
  await createFoodApi({ request }).logMeal('2026-11-21', 'lunch', meal, 2);
  const { body } = request.mock.calls[0][1];
  // The sugar is that of the foods which have a figure; the server marks it as such.
  expect(body).toMatchObject({ calories: 1000, proteinG: 40, dietaryFibersG: 0, sugarsG: 8 });
  for (const key of ['saturatedFatG', 'cholesterolMg', 'potassiumMg']) expect(body).not.toHaveProperty(key);
});

test('sends the 0 of an older server, which does not tell what is missing', async () => {
  const request = jest.fn();
  await createFoodApi({ request }).logMeal('2026-11-21', 'lunch',
    { id: 3, name: 'Bento', items: [], nutritionSummary: { calories: 500, sugar: 0, saturatedFat: 0 } }, 1);
  expect(request.mock.calls[0][1].body).toMatchObject({ sugarsG: 0, saturatedFatG: 0 });
});

test('counts what is known of an incomplete meal for the warning about the limits', () => {
  const meal = { id: 3, name: 'Bento', items: [], nutritionSummary: { saturatedFat: 15, incompleteNutrients: ['saturatedFat'] } };
  expect(scaledMealNutrients(meal, 2)).toMatchObject({ saturatedFatG: 30 });
});
