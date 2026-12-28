import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import type { UserProfile } from '../../account/api';
import { HealthSection } from '../health-section';

// Meal splits belong to cooking, which is set aside; the code stays and stays tested.
jest.mock('../../../lib/features', () => ({ features: { cooking: true, exercise: false, nutrientFilters: false } }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: 'en', ready: true }) }));

const mockRequest = jest.fn();
let mockSetProfile: (profile: UserProfile) => void;
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, setProfile: (profile: UserProfile) => mockSetProfile(profile) }),
}));

const savedProfile: UserProfile = {
  id: 7, displayName: 'Lan', isProfileComplete: true, conditionTypes: [], barriers: [],
  mealSplits: { breakfast: 20, lunch: 40, dinner: 30, snack: 10 },
};

function Section() {
  const [profile, setProfile] = useState(savedProfile);
  mockSetProfile = setProfile;
  return <HealthSection profile={profile} report={jest.fn()} startOpen />;
}

function open(updated = savedProfile) {
  mockRequest.mockReset().mockResolvedValue(updated);
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><Section /></QueryClientProvider>);
}
const save = () => fireEvent.press(screen.getByRole('button', { name: 'Save health details' }));

test('blocks saving meal splits until four whole percents total 100%', async () => {
  open();
  fireEvent.changeText(screen.getByLabelText('Breakfast (%)'), '21');
  expect(screen.getByText('Total · 101%')).toBeTruthy();
  save();
  expect(mockRequest).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText('Breakfast (%)'), '20.5');
  fireEvent.changeText(screen.getByLabelText('Lunch (%)'), '39.5');
  save();
  expect(mockRequest).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText('Breakfast (%)'), '30');
  fireEvent.changeText(screen.getByLabelText('Lunch (%)'), '30');
  save();
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('users/health-profile', {
    method: 'PATCH',
    body: { mealSplits: { breakfast: 30, lunch: 30, dinner: 30, snack: 10 } },
  }));
  expect(await screen.findByText('Saved.')).toBeTruthy();
});

test('saves a reset as null and displays the server default splits', async () => {
  open({ ...savedProfile, mealSplits: { breakfast: 25, lunch: 35, dinner: 30, snack: 10 } });
  fireEvent.press(screen.getByRole('button', { name: 'Use the default split' }));
  save();

  expect(await screen.findByText('Saved.')).toBeTruthy();
  expect(mockRequest).toHaveBeenCalledWith('users/health-profile', { method: 'PATCH', body: { mealSplits: null } });
  expect(screen.getByDisplayValue('25')).toBeTruthy();
  expect(screen.getByDisplayValue('35')).toBeTruthy();
});
