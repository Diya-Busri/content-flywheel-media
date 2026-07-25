/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { fireEvent, render } from '@testing-library/react-native';

import EditProfileScreen from '../edit-profile';

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'creator_business_modes_v1' ? false : actual.isFeatureEnabled(flag)),
  };
});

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

// Deliberately a non-'personal' persisted mode (imagine the flag was
// enabled earlier, the user set 'creator', then the flag was disabled
// again) — this is the case that actually distinguishes "the field is
// omitted" from "the field happens to be undefined/personal by
// coincidence." If handleSave ever regresses to always including
// accountMode, this profile's value would leak through unmistakably.
const mockProfile: MockProfile = {
  id: 'user-1',
  username: 'zolop_user',
  display_name: 'Zolop User',
  bio: null,
  avatar_path: null,
  banner_path: null,
  is_private: false,
  account_mode: 'creator',
  brand_logo_path: null,
};

const mockUpdateProfile = jest.fn().mockResolvedValue({ ok: true });

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ profile: mockProfile, updateProfile: mockUpdateProfile }),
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
  mockUpdateProfile.mockClear().mockResolvedValue({ ok: true });
});

test('the mode selector is absent when creator_business_modes_v1 is disabled', async () => {
  const view = await render(<EditProfileScreen />);
  expect(view.queryByText('Account type')).toBeNull();
  expect(view.queryByText('Creator')).toBeNull();
  expect(view.queryByText('Business')).toBeNull();
});

test('saving unrelated changes never includes an accountMode key when the flag is disabled', async () => {
  const view = await render(<EditProfileScreen />);
  await fireEvent.changeText(view.getByDisplayValue('Zolop User'), 'Updated Name');
  await fireEvent.press(view.getByText('Save changes'));

  expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
  const call = mockUpdateProfile.mock.calls[0][0];
  expect('accountMode' in call).toBe(false);
  expect(call.accountMode).toBeUndefined();
  expect(call.displayName).toBe('Updated Name');
});
