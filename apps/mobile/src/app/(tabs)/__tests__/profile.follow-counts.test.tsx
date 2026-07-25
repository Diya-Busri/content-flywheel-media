/// <reference types="jest" />
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import ProfileScreen from '../profile';

// F10 (Launch Blocker 2) — own-profile FollowCounts rendering. See
// profile.account-mode-badge.test.tsx for the established stubbing
// approach for ProfileContentList.
jest.mock('@/components/profile/profile-content-list', () => ({
  ProfileContentList: ({ header }: { header: ReactNode }) => header,
}));

const mockUseFollowCounts = jest.fn();
jest.mock('@/lib/use-follow-counts', () => ({
  useFollowCounts: (...args: unknown[]) => mockUseFollowCounts(...args),
}));

const mockProfile = {
  id: 'user-1',
  username: 'zolop_user',
  display_name: 'Zolop User',
  bio: null,
  avatar_path: null,
  banner_path: null,
  is_private: false,
  account_mode: 'personal',
  brand_logo_path: null,
};

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: () => null,
}));

jest.mock('@/lib/use-profile-links', () => ({
  useProfileLinks: () => ({ links: [] }),
  openProfileLink: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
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
  mockUseFollowCounts.mockReturnValue({
    followerCount: 4,
    followingCount: 9,
    isLoading: false,
    error: null,
    refresh: jest.fn(),
  });
});

test('passes the own profile id to useFollowCounts and renders both counts', async () => {
  const view = await render(<ProfileScreen />);
  expect(mockUseFollowCounts).toHaveBeenCalledWith('user-1');
  expect(view.getByText('4 Followers')).toBeTruthy();
  expect(view.getByText('9 Following')).toBeTruthy();
});

test('renders nothing extra while counts are loading', async () => {
  mockUseFollowCounts.mockReturnValue({
    followerCount: null,
    followingCount: null,
    isLoading: true,
    error: null,
    refresh: jest.fn(),
  });
  const view = await render(<ProfileScreen />);
  expect(view.queryByText('Followers')).toBeNull();
  expect(view.queryByText('Following')).toBeNull();
});
