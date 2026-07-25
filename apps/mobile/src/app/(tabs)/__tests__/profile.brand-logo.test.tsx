/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import ProfileScreen from '../profile';

// Task 8.3 — own-profile logo rendering. ProfileContentList owns its own
// FlashList/useProfileFeed data fetching, irrelevant to this suite, so
// it's stubbed down to just its `header` prop (the profile-metadata
// block this suite actually inspects) rather than pulled in whole.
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
  banner_path: string | null;
  is_private: boolean;
  account_mode: AccountMode;
  brand_logo_path: string | null;
};

let mockProfile: MockProfile = {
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
  getProfileMediaUrl: (path: string | null | undefined) => mockGetProfileMediaUrl(path),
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

function urlFor(path: string | null) {
  return path ? `https://cdn.example.com/${path}` : null;
}

beforeEach(() => {
  mockProfile = {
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
  mockGetProfileMediaUrl.mockReset().mockImplementation(urlFor);
});

test('renders the logo for an eligible mode with a stored logo', async () => {
  mockProfile = { ...mockProfile, account_mode: 'creator', brand_logo_path: 'user-1/logo.png' };
  const view = await render(<ProfileScreen />);
  expect(view.getByLabelText('Profile logo')).toBeTruthy();
});

test('renders nothing for personal mode, even when a stored logo exists', async () => {
  mockProfile = { ...mockProfile, account_mode: 'personal', brand_logo_path: 'user-1/logo.png' };
  const view = await render(<ProfileScreen />);
  expect(view.queryByLabelText('Profile logo')).toBeNull();
});

test('renders nothing when brand_logo_path is null, even for an eligible mode', async () => {
  mockProfile = { ...mockProfile, account_mode: 'business', brand_logo_path: null };
  const view = await render(<ProfileScreen />);
  expect(view.queryByLabelText('Profile logo')).toBeNull();
});
