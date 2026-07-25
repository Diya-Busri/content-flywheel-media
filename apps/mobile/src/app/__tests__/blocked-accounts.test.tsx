/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import BlockedAccountsScreen from '../blocked-accounts';

// F4 (Year 1.5 frontend audit) — no test existed for this screen before
// F4. Covers loading/error/empty/list states, the new Try again retry
// button (refresh() existed on useBlockedAccounts but was never called),
// and unblock.

const mockRefresh = jest.fn();
const mockUnblock = jest.fn().mockResolvedValue({ ok: true });

let mockAccounts: { id: string; username: string; display_name: string | null }[] = [];
let mockIsLoading = false;
let mockError: string | null = null;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockedAccounts: () => ({
    accounts: mockAccounts,
    isLoading: mockIsLoading,
    error: mockError,
    refresh: mockRefresh,
    unblock: mockUnblock,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockAccounts = [];
  mockIsLoading = false;
  mockError = null;
});

test('shows an empty state when there are no blocked accounts', async () => {
  const view = await render(<BlockedAccountsScreen />);
  expect(view.getByText('No blocked accounts')).toBeTruthy();
});

test('shows no empty/error/list content while loading', async () => {
  mockIsLoading = true;
  const view = await render(<BlockedAccountsScreen />);
  expect(view.queryByText('No blocked accounts')).toBeNull();
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  mockError = 'Could not load your blocked accounts.';
  const view = await render(<BlockedAccountsScreen />);
  expect(view.getByText('Could not load your blocked accounts.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('lists blocked accounts and unblocking calls unblock with the account id', async () => {
  mockAccounts = [{ id: 'acct-1', username: 'someone', display_name: 'Someone' }];
  const view = await render(<BlockedAccountsScreen />);
  expect(view.getByText('Someone')).toBeTruthy();

  await fireEvent.press(view.getByText('Unblock'));
  await waitFor(() => expect(mockUnblock).toHaveBeenCalledWith('acct-1'));
});
