// Parts set aside for later. Their code, API and data stay; only the phone app hides them.
export const features = {
  cooking: false, exercise: false, nutrientFilters: false, labelScan: true,
  // To switch it on again, also change the allergy note of the onboarding and put the title rows in routes.test.tsx back.
  advice: false,
} as const;
