/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import PublicProfileScreen from '../[username]';

// Task 8.4 — public-profile AccountModeBadge rendering, and the logo
// activation Task 8.3 deferred (profile is now typed with account_mode).
// ProfileContentList owns its own FlashList/useProfileFeed data fetching,
// irrelevant here, so it's stubbed to just its `header` prop — same
// technique as profile.brand-logo.test.tsx.
jest.mock('@/components/profile/profile-content-list', () => ({
  ProfileContentList: ({ header }: { header: ReactNode }) => header,
}));

const mockGetProfileMediaUrl = jest.fn();

type MockProfile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  is_private: boolean;
  created_at: string;
  banner_path: string | null;
  brand_logo_path: string | null;
  account_mode: AccountMode;
  links: never[];
};

let mockProfile: MockProfile = {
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

jest.mock('@/lib/use-profile', () => ({
  useProfile: () => ({
    profile: mockProfile,
    followStatus: 'none',
    isSelf: false,
    isLoading: false,
    isMutating: false,
    error: null,
    follow: jest.fn(),
    unfollow: jest.fn(),
  }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: (path: string | null | undefined) => mockGetProfileMediaUrl(path),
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

function urlFor(path: string | null) {
  return path ? `https://cdn.example.com/${path}` : null;
}

beforeEach(() => {
  mockProfile = {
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
  mockGetProfileMediaUrl.mockReset().mockImplementation(urlFor);
});

test('renders the canonical AccountModeBadge label for a creator profile', async () => {
  mockProfile = { ...mockProfile, account_mode: 'creator' };
  const view = await render(<PublicProfileScreen />);
  expect(view.getByText('Creator')).toBeTruthy();
});

test('renders no badge for a personal profile', async () => {
  const view = await render(<PublicProfileScreen />);
  expect(view.queryByText('Creator')).toBeNull();
  expect(view.queryByText('Business')).toBeNull();
});

test('renders the logo for an eligible public profile with a stored logo', async () => {
  mockProfile = { ...mockProfile, account_mode: 'business', brand_logo_path: 'author-1/logo.png' };
  const view = await render(<PublicProfileScreen />);
  expect(view.getByLabelText('Profile logo')).toBeTruthy();
});

test('suppresses the stored logo for a personal-mode public profile', async () => {
  mockProfile = { ...mockProfile, account_mode: 'personal', brand_logo_path: 'author-1/logo.png' };
  const view = await render(<PublicProfileScreen />);
  expect(view.queryByLabelText('Profile logo')).toBeNull();
});
