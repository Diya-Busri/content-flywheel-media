/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import PublicProfileScreen from '../[username]';

// F4 (Year 1.5 frontend audit) — covers the three genuine gaps this phase
// closed on this screen: the error state never had a retry button
// (refresh() existed on useProfile but was never called), blocking never
// asked for confirmation, and neither follow nor block accounted for
// being offline. ProfileContentList's own empty/private-content states are
// out of scope here — that distinction was already correct before F4 and
// is stubbed away below, same technique as [username].account-mode.test.tsx.

jest.mock('@/components/profile/profile-content-list', () => ({
  ProfileContentList: ({ header }: { header: ReactNode }) => header,
}));

const mockRefresh = jest.fn();
const mockFollow = jest.fn().mockResolvedValue({ ok: true });
const mockUnfollow = jest.fn().mockResolvedValue({ ok: true });
const mockBlockUser = jest.fn().mockResolvedValue({ ok: true });
const mockConfirm = jest.fn().mockResolvedValue(true);
const mockRouterReplace = jest.fn();

let mockIsLoading = false;
let mockError: string | null = null;
let mockIsOnline = true;
let mockFollowStatus: 'none' | 'pending' | 'accepted' = 'none';

const mockProfile = {
  id: 'author-1',
  username: 'author',
  display_name: 'Author',
  bio: null,
  avatar_path: null,
  is_private: false,
  created_at: 't0',
  banner_path: null,
  brand_logo_path: null,
  account_mode: 'personal' as const,
  links: [] as never[],
};

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/use-profile', () => ({
  useProfile: () => ({
    profile: mockIsLoading || mockError ? null : mockProfile,
    followStatus: mockFollowStatus,
    isSelf: false,
    isLoading: mockIsLoading,
    isMutating: false,
    error: mockError,
    refresh: mockRefresh,
    follow: mockFollow,
    unfollow: mockUnfollow,
  }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: mockBlockUser }),
}));

jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirm(...args),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: () => null,
}));

jest.mock('@/lib/use-profile-links', () => ({
  openProfileLink: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  useLocalSearchParams: () => ({ username: 'author' }),
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockConfirm.mockResolvedValue(true);
  mockIsLoading = false;
  mockError = null;
  mockIsOnline = true;
  mockFollowStatus = 'none';
});

test('shows a spinner while loading, with no error or content', async () => {
  mockIsLoading = true;
  const view = await render(<PublicProfileScreen />);
  expect(view.queryByText('This profile could not be found.')).toBeNull();
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  mockError = 'Could not load this profile.';
  const view = await render(<PublicProfileScreen />);
  expect(view.getByText('Could not load this profile.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('blocking requires confirmation before calling blockUser', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<PublicProfileScreen />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const blockButton = buttons.find((b) => b.text === 'Block @author');

  await blockButton?.onPress?.();

  expect(mockConfirm).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mockBlockUser).toHaveBeenCalledWith('author-1'));
});

test('declining the confirmation does not call blockUser', async () => {
  mockConfirm.mockResolvedValue(false);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<PublicProfileScreen />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const blockButton = buttons.find((b) => b.text === 'Block @author');

  await blockButton?.onPress?.();

  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(mockBlockUser).not.toHaveBeenCalled();
});

test('the Follow button is disabled while offline', async () => {
  mockIsOnline = false;
  const view = await render(<PublicProfileScreen />);
  const button = view.getByRole('button', { name: 'Follow' });
  expect(button.props.accessibilityState.disabled).toBe(true);

  fireEvent.press(button);
  expect(mockFollow).not.toHaveBeenCalled();
});

test('pressing Follow while online calls follow()', async () => {
  const view = await render(<PublicProfileScreen />);
  await fireEvent.press(view.getByRole('button', { name: 'Follow' }));
  await waitFor(() => expect(mockFollow).toHaveBeenCalledTimes(1));
});

test('shows an offline notice for follow/block actions while offline', async () => {
  mockIsOnline = false;
  const view = await render(<PublicProfileScreen />);
  expect(view.getByText("You're offline. Connect to the internet to follow or block this account.")).toBeTruthy();
});
