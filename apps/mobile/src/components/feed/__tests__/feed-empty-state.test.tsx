/// <reference types="jest" />
import type { Profile } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { FeedEmptyState } from '../feed-empty-state';

// F10 — no test existed for this component before F10. Covers the new
// offline pre-check on the Suggested Accounts follow button, matching the
// gap fixed in feed-context.offline.test.tsx.

const mockFollowUser = jest.fn();
const mockRouterPush = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ followUser: mockFollowUser }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

const ACCOUNT: Profile = {
  id: 'account-1',
  username: 'someone',
  display_name: 'Someone',
} as Profile;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockFollowUser.mockResolvedValue({ ok: true });
});

test('following while offline shows a friendly alert and never calls followUser', async () => {
  mockIsOnline = false;
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<FeedEmptyState suggestedAccounts={[ACCOUNT]} />);

  await fireEvent.press(view.getByText('Follow'));

  expect(mockFollowUser).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to follow this account.');
});

test('following while online calls followUser and shows Following on success', async () => {
  const view = await render(<FeedEmptyState suggestedAccounts={[ACCOUNT]} />);

  await fireEvent.press(view.getByText('Follow'));

  expect(mockFollowUser).toHaveBeenCalledWith('account-1');
  await waitFor(() => expect(view.getByText('Following')).toBeTruthy());
});

test('a failed follow surfaces a friendly alert', async () => {
  mockFollowUser.mockResolvedValue({ ok: false, error: 'Could not follow.' });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<FeedEmptyState suggestedAccounts={[ACCOUNT]} />);

  await fireEvent.press(view.getByText('Follow'));

  await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not follow this account', 'Could not follow.'));
});

// T5 — the empty Home feed leads with producing: the primary CTA creates a
// Progress Update, and "Find people to follow" is the demoted secondary.
test('the primary CTA creates a Progress Update via the existing route', async () => {
  const view = await render(<FeedEmptyState suggestedAccounts={[]} />);
  fireEvent.press(view.getByText('Share an update'));
  expect(mockRouterPush).toHaveBeenCalledWith('/create/progress-update');
});

test('the secondary CTA (find people to follow) goes to Discover', async () => {
  const view = await render(<FeedEmptyState suggestedAccounts={[]} />);
  fireEvent.press(view.getByText('Find people to follow'));
  expect(mockRouterPush).toHaveBeenCalledWith('/discover');
});
