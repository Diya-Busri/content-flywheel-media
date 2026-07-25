/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import EditProfileScreen from '../edit-profile';

// Task 8.4 — static per-file mock of creator_business_modes_v1: true,
// same convention as purpose-badge.test.tsx/purpose-badge.flag-
// disabled.test.tsx. The disabled case lives in
// edit-profile.mode-selection.flag-disabled.test.tsx.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'creator_business_modes_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

const mockUpdateProfile = jest.fn().mockResolvedValue({ ok: true });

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

let mockCurrentProfile: MockProfile = {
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
  useAuth: () => ({ profile: mockCurrentProfile, updateProfile: mockUpdateProfile }),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: () => null,
  useAvatar: () => ({ uploadAvatar: jest.fn(), removeAvatar: jest.fn() }),
  useBanner: () => ({ uploadBanner: jest.fn(), removeBanner: jest.fn() }),
  useBrandLogo: () => ({ uploadBrandLogo: jest.fn(), removeBrandLogo: jest.fn() }),
}));

jest.mock('@/lib/use-profile-links', () => ({
  useProfileLinks: () => ({ links: [], addLink: jest.fn(), removeLink: jest.fn(), moveLink: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}));

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  mockCurrentProfile = {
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
  mockUpdateProfile.mockClear().mockResolvedValue({ ok: true });
});

test('the mode selector is visible with all three canonical labels when the flag is enabled', async () => {
  const view = await render(<EditProfileScreen />);
  expect(view.getByText('Account type')).toBeTruthy();
  expect(view.getByText('Personal')).toBeTruthy();
  expect(view.getByText('Creator')).toBeTruthy();
  expect(view.getByText('Business')).toBeTruthy();
});

test('selecting Creator and saving calls updateProfile with accountMode: "creator"', async () => {
  const view = await render(<EditProfileScreen />);
  await fireEvent.press(view.getByText('Creator'));
  await fireEvent.press(view.getByText('Save changes'));
  await waitFor(() =>
    expect(mockUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ accountMode: 'creator' }))
  );
});

test('selecting Business and saving calls updateProfile with accountMode: "business"', async () => {
  const view = await render(<EditProfileScreen />);
  await fireEvent.press(view.getByText('Business'));
  await fireEvent.press(view.getByText('Save changes'));
  await waitFor(() =>
    expect(mockUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ accountMode: 'business' }))
  );
});

test('leaving the selection on Personal and saving calls updateProfile with accountMode: "personal"', async () => {
  const view = await render(<EditProfileScreen />);
  await fireEvent.press(view.getByText('Save changes'));
  await waitFor(() =>
    expect(mockUpdateProfile).toHaveBeenCalledWith(expect.objectContaining({ accountMode: 'personal' }))
  );
});
