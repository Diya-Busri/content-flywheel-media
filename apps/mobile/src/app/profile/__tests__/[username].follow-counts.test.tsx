/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import PublicProfileScreen from '../[username]';

// F10 (Launch Blocker 2) — public-profile FollowCounts rendering, and the
// refresh-after-follow/unfollow wiring (counts live in their own hook,
// separate from useProfile's own follow()/unfollow()).
jest.mock('@/components/profile/profile-content-list', () => ({
  ProfileContentList: ({ header }: { header: ReactNode }) => header,
}));

const mockUseFollowCounts = jest.fn();
const mockRefreshFollowCounts = jest.fn();
jest.mock('@/lib/use-follow-counts', () => ({
  useFollowCounts: (...args: unknown[]) => mockUseFollowCounts(...args),
}));

const mockFollow = jest.fn();
const mockUnfollow = jest.fn();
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
  account_mode: 'personal',
  links: [],
};

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: true }),
}));

jest.mock('@/lib/use-profile', () => ({
  useProfile: () => ({
    profile: mockProfile,
    followStatus: mockFollowStatus,
    isSelf: false,
    isLoading: false,
    isMutating: false,
    error: null,
    refresh: jest.fn(),
    follow: mockFollow,
    unfollow: mockUnfollow,
  }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: () => null,
}));

jest.mock('@/lib/use-profile-links', () => ({
  openProfileLink: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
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
  mockFollowStatus = 'none';
  mockUseFollowCounts.mockReturnValue({
    followerCount: 7,
    followingCount: 2,
    isLoading: false,
    error: null,
    refresh: mockRefreshFollowCounts,
  });
});

test('passes the viewed profile id to useFollowCounts and renders both counts', async () => {
  const view = await render(<PublicProfileScreen />);
  expect(mockUseFollowCounts).toHaveBeenCalledWith('author-1');
  expect(view.getByText('7 Followers')).toBeTruthy();
  expect(view.getByText('2 Following')).toBeTruthy();
});

test('a successful follow refreshes the follow counts', async () => {
  mockFollow.mockResolvedValue({ ok: true });
  const view = await render(<PublicProfileScreen />);

  await fireEvent.press(view.getByText('Follow'));

  await waitFor(() => expect(mockFollow).toHaveBeenCalledTimes(1));
  expect(mockRefreshFollowCounts).toHaveBeenCalledTimes(1);
});

test('a failed follow does not refresh the follow counts', async () => {
  mockFollow.mockResolvedValue({ ok: false, error: 'Could not follow.' });
  const view = await render(<PublicProfileScreen />);

  await fireEvent.press(view.getByText('Follow'));

  await waitFor(() => expect(mockFollow).toHaveBeenCalledTimes(1));
  expect(mockRefreshFollowCounts).not.toHaveBeenCalled();
});

test('a successful unfollow refreshes the follow counts', async () => {
  mockFollowStatus = 'accepted';
  mockUnfollow.mockResolvedValue({ ok: true });
  const view = await render(<PublicProfileScreen />);

  await fireEvent.press(view.getByText('Following'));

  await waitFor(() => expect(mockUnfollow).toHaveBeenCalledTimes(1));
  expect(mockRefreshFollowCounts).toHaveBeenCalledTimes(1);
});
