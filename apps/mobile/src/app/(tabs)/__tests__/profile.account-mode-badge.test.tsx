/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import ProfileScreen from '../profile';

// Task 8.4 — own-profile AccountModeBadge rendering. See
// profile.brand-logo.test.tsx for why ProfileContentList is stubbed to
// just its `header` prop.
jest.mock('@/components/profile/profile-content-list', () => ({
  ProfileContentList: ({ header }: { header: ReactNode }) => header,
}));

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
});

test('renders the canonical label for a business own-profile', async () => {
  mockProfile = { ...mockProfile, account_mode: 'business' };
  const view = await render(<ProfileScreen />);
  expect(view.getByText('Business')).toBeTruthy();
});

test('renders no badge for a personal own-profile', async () => {
  const view = await render(<ProfileScreen />);
  expect(view.queryByText('Creator')).toBeNull();
  expect(view.queryByText('Business')).toBeNull();
});
