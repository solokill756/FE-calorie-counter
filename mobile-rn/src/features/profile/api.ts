import type { ApiClient } from '../../lib/api-client';
import type { MealSplits, UserProfile } from '../account/api';

/** The first four are offered; the others are goals people chose in an earlier version. */
export type GoalType = 'weight_loss' | 'maintenance' | 'weight_gain' | 'muscle_gain'
  | 'modify_diet' | 'plan_meals' | 'manage_stress' | 'stay_active';

export type ProfilePatch = {
  displayName?: string;
  email?: string;
  newPassword?: string;
  avatarUrl?: string;
};

export type HealthProfilePatch = {
  age?: number;
  gender?: string;
  heightCm?: number;
  activityLevel?: string;
  /** null clears it. */
  goalWeightKg?: number | null;
  conditionTypes?: string[];
  allergies?: string[];
  mealSplits?: MealSplits | null;
};

export function createProfileApi(api: ApiClient) {
  const updateProfile = (body: ProfilePatch) =>
    api.request<UserProfile>('users/profile', { method: 'PATCH', body });

  return {
    updateProfile,
    updateProfileWithPhoto: async (body: ProfilePatch, upload: () => Promise<string>) =>
      updateProfile({ ...body, avatarUrl: await upload() }),
    updateHealthProfile: (body: HealthProfilePatch) =>
      api.request<UserProfile>('users/health-profile', { method: 'PATCH', body }),
    /** Without calories the server works them out from the profile and the goal. */
    updateGoal: (goalType: GoalType, targetCalories?: number) => api.request<UserProfile>('users/goal', {
      method: 'PATCH', body: targetCalories === undefined ? { goalType } : { goalType, targetCalories },
    }),
  };
}
