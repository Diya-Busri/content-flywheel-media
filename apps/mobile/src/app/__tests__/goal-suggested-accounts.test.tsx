/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// Onboarding redesign, Task 2 — no test existed for this screen before
// this task. Covers: real RPC call (get_suggested_accounts, not a mock),
// loading/error/offline/empty states, follow, and Done completing
// onboarding and returning to Home.

const mockRpc = jest.fn();
const mockFollow = jest.fn();
const mockCompleteGoalOnboarding = jest.fn();
const mockReplace = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

jest.mock('@/lib/use-follow', () => ({
  useFollowAccount: () => ({ follow: (...args: unknown[]) => mockFollow(...args), unfollow: jest.fn() }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ completeGoalOnboarding: (...args: unknown[]) => mockCompleteGoalOnboarding(...args) }),
}));

jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: jest.fn() },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import GoalSuggestedAccountsScreen from '../goal-suggested-accounts';

const ACCOUNT = {
  id: 'account-1',
  username: 'someone',
  display_name: 'Someone',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockCompleteGoalOnboarding.mockResolvedValue({ ok: true });
  mockFollow.mockResolvedValue({ ok: true });
});

test('calls the real get_suggested_accounts RPC, not a mock/placeholder list', async () => {
  mockRpc.mockResolvedValue({ data: [ACCOUNT], error: null });
  const view = await render(<GoalSuggestedAccountsScreen />);

  await waitFor(() => expect(view.getByText('Someone')).toBeTruthy());
  expect(mockRpc).toHaveBeenCalledWith('get_suggested_accounts', { p_limit: 8 });
});

test('shows the honest empty state when the RPC returns no accounts', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  const view = await render(<GoalSuggestedAccountsScreen />);

  await waitFor(() =>
    expect(
      view.getByText("You're ready to explore. We'll recommend people as the community grows.")
    ).toBeTruthy()
  );
});

test('a failed load shows a friendly error with retry', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  const view = await render(<GoalSuggestedAccountsScreen />);

  await waitFor(() => expect(view.getByText('boom')).toBeTruthy());

  mockRpc.mockResolvedValue({ data: [ACCOUNT], error: null });
  await fireEvent.press(view.getByText('Try again'));

  await waitFor(() => expect(view.getByText('Someone')).toBeTruthy());
});

test('offline on load shows a friendly message instead of calling the RPC', async () => {
  mockIsOnline = false;
  const view = await render(<GoalSuggestedAccountsScreen />);

  await waitFor(() => expect(view.getByText(/You're offline/)).toBeTruthy());
  expect(mockRpc).not.toHaveBeenCalled();
});

test('following an account calls the real follow hook, not local-only state', async () => {
  mockRpc.mockResolvedValue({ data: [ACCOUNT], error: null });
  const view = await render(<GoalSuggestedAccountsScreen />);
  await waitFor(() => expect(view.getByText('Someone')).toBeTruthy());

  await fireEvent.press(view.getByText('Follow'));

  expect(mockFollow).toHaveBeenCalledWith('account-1');
  await waitFor(() => expect(view.getByText('Following')).toBeTruthy());
});

test('Done completes onboarding and returns to Home, whether or not anyone was followed', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  const view = await render(<GoalSuggestedAccountsScreen />);
  await waitFor(() => expect(view.getByText(/ready to explore/)).toBeTruthy());

  await fireEvent.press(view.getByText('Done'));

  expect(mockCompleteGoalOnboarding).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)'));
});

test('a failed Done shows an error and does not navigate away', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  mockCompleteGoalOnboarding.mockResolvedValue({ ok: false, error: 'Could not finish onboarding.' });
  const view = await render(<GoalSuggestedAccountsScreen />);
  await waitFor(() => expect(view.getByText(/ready to explore/)).toBeTruthy());

  await fireEvent.press(view.getByText('Done'));

  await waitFor(() => expect(view.getByText('Could not finish onboarding.')).toBeTruthy());
  expect(mockReplace).not.toHaveBeenCalled();
});
