import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Recover from '../../../app/(auth)/recover';

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({}) }));
jest.mock('../session', () => ({
  useSession: () => ({ account: { forgot: async () => ({ success: true }) } }),
}));

test('stays on the request screen when no reset code is returned and allows manual entry', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })}>
      <Recover />
    </QueryClientProvider>,
  );

  fireEvent.changeText(screen.getByLabelText('Email Address'), 'user@example.com');
  fireEvent.press(screen.getByRole('button', { name: /^(send|request) reset code$/i }));
  expect(await screen.findByText('Enter the reset code if you received one.')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Reset token')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'I already have a reset code' }));
  expect(screen.getByLabelText('Reset token')).toBeOnTheScreen();
});
