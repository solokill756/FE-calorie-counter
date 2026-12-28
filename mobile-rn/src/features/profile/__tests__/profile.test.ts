import { profileOptionsCopy } from '../../account/profile-options-copy';
import { createProfileApi } from '../api';
import { profileCopy } from '../profile-copy';

test('sends one of the eight goal slugs and returns the new nutrition targets', async () => {
  const profile = { id: 42, nutritionTargets: { targetCalories: 1850 } };
  const request = jest.fn().mockResolvedValue(profile);
  const api = createProfileApi({ request });
  expect(Object.keys(profileOptionsCopy.en.goals)).toHaveLength(8);
  await expect(api.updateGoal('weight_loss')).resolves.toEqual(profile);
  expect(request).toHaveBeenCalledWith('users/goal', { method: 'PATCH', body: { goalType: 'weight_loss' } });
  await api.updateGoal('plan_meals', 1800);
  expect(request).toHaveBeenLastCalledWith('users/goal', {
    method: 'PATCH', body: { goalType: 'plan_meals', targetCalories: 1800 },
  });
});

test('every sentence is there and none makes a promise about health', () => {
  const texts = (value: object): string[] =>
    Object.values(value).flatMap((item) => (typeof item === 'string' ? [item] : texts(item as object)));
  for (const text of texts(profileCopy)) {
    expect(text.trim()).not.toBe('');
    expect(text).not.toMatch(/an toàn|yên tâm|安全|\bsafe\b|sodium|natri\b/i);
  }
});

test('does not patch the profile when image upload fails', async () => {
  const request = jest.fn();
  const upload = jest.fn().mockRejectedValue(new Error('Upload failed'));
  const api = createProfileApi({ request });
  await expect(api.updateProfileWithPhoto({ displayName: 'Lan' }, upload)).rejects.toThrow('Upload failed');
  expect(request).not.toHaveBeenCalled();
});
