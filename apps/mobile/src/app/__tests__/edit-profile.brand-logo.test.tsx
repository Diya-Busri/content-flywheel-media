/// <reference types="jest" />
import type { AccountMode } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

import EditProfileScreen from '../edit-profile';

// Task 8.3 — mirrors edit-profile.remove.test.tsx's exact mocking
// pattern, scoped to the logo section's mode-gating and removal-confirm
// flow (already proven generically for avatar/banner in that file).
const mockUploadBrandLogo = jest.fn();
const mockRemoveBrandLogo = jest.fn();
const mockGetProfileMediaUrl = jest.fn();

type MockProfile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  is_private: boolean;
  created_at: string;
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
  created_at: 't0',
  account_mode: 'personal',
  brand_logo_path: null,
};

const ORIGINAL_OS = Platform.OS;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    profile: mockCurrentProfile,
    updateProfile: jest.fn().mockResolvedValue({ ok: true }),
  }),
}));

jest.mock('@/lib/use-profile-media', () => ({
  getProfileMediaUrl: (path: string | null | undefined) => mockGetProfileMediaUrl(path),
  useAvatar: () => ({ uploadAvatar: jest.fn(), removeAvatar: jest.fn() }),
  useBanner: () => ({ uploadBanner: jest.fn(), removeBanner: jest.fn() }),
  useBrandLogo: () => ({ uploadBrandLogo: mockUploadBrandLogo, removeBrandLogo: mockRemoveBrandLogo }),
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

// isFeatureEnabled is left real (not stubbed true, unlike
// edit-profile.remove.test.tsx) — this suite's whole point is that the
// logo section is gated by supportsBrandLogo() alone, independent of
// profile_customisation_v1, so it must render correctly regardless of
// that flag's value. supportsBrandLogo itself is left real too — it's
// the exact function under indirect test here.

function urlFor(path: string | null) {
  return path ? `https://cdn.example.com/${path}` : null;
}

beforeEach(() => {
  mockCurrentProfile = {
    id: 'user-1',
    username: 'zolop_user',
    display_name: 'Zolop User',
    bio: null,
    avatar_path: null,
    banner_path: null,
    is_private: false,
    created_at: 't0',
    account_mode: 'personal',
    brand_logo_path: null,
  };
  mockGetProfileMediaUrl.mockImplementation(urlFor);
  mockUploadBrandLogo.mockReset();
  mockRemoveBrandLogo.mockReset().mockResolvedValue({ ok: true });
});

afterEach(() => {
  Platform.OS = ORIGINAL_OS;
  jest.restoreAllMocks();
});

test('logo controls are hidden for personal mode', async () => {
  mockCurrentProfile = { ...mockCurrentProfile, account_mode: 'personal', brand_logo_path: 'user-1/logo.png' };
  const view = await render(<EditProfileScreen />);
  expect(view.queryByText('Logo')).toBeNull();
  expect(view.queryByLabelText('Add logo')).toBeNull();
  expect(view.queryByLabelText('Change logo')).toBeNull();
});

test('logo controls are visible for creator mode', async () => {
  mockCurrentProfile = { ...mockCurrentProfile, account_mode: 'creator' };
  const view = await render(<EditProfileScreen />);
  expect(view.getByText('Logo')).toBeTruthy();
  expect(view.getByLabelText('Add logo')).toBeTruthy();
});

test('logo controls are visible for business mode', async () => {
  mockCurrentProfile = { ...mockCurrentProfile, account_mode: 'business' };
  const view = await render(<EditProfileScreen />);
  expect(view.getByText('Logo')).toBeTruthy();
  expect(view.getByLabelText('Add logo')).toBeTruthy();
});

test('an existing logo is shown as "Change logo" with a Remove action, for an eligible mode', async () => {
  mockCurrentProfile = { ...mockCurrentProfile, account_mode: 'business', brand_logo_path: 'user-1/logo-old.png' };
  const view = await render(<EditProfileScreen />);
  expect(view.getByLabelText('Change logo')).toBeTruthy();
  expect(view.getByText('Remove')).toBeTruthy();
});

describe('removal confirmation', () => {
  beforeEach(() => {
    mockCurrentProfile = { ...mockCurrentProfile, account_mode: 'creator', brand_logo_path: 'user-1/logo-old.png' };
  });

  test('on web, confirming removes the logo and it falls back to the placeholder', async () => {
    Platform.OS = 'web';
    window.confirm = jest.fn().mockReturnValue(true);
    mockRemoveBrandLogo.mockImplementation(async () => {
      mockCurrentProfile = { ...mockCurrentProfile, brand_logo_path: null };
      return { ok: true };
    });

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getByText('Remove'));
    await waitFor(() => expect(mockRemoveBrandLogo).toHaveBeenCalledTimes(1));

    view.rerender(<EditProfileScreen />);
    await waitFor(() => expect(view.getByLabelText('Add logo')).toBeTruthy());
  });

  test('on web, cancelling does not remove the logo', async () => {
    Platform.OS = 'web';
    window.confirm = jest.fn().mockReturnValue(false);

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getByText('Remove'));

    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    expect(mockRemoveBrandLogo).not.toHaveBeenCalled();
    expect(view.getByLabelText('Change logo')).toBeTruthy();
  });

  test('on native, removal goes through Alert.alert, not window.confirm', async () => {
    Platform.OS = 'ios';
    const confirmSpy = jest.fn();
    window.confirm = confirmSpy;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getByText('Remove'));

    await waitFor(() => expect(mockRemoveBrandLogo).toHaveBeenCalledTimes(1));
    expect(alertSpy).toHaveBeenCalledWith('Remove logo?', undefined, expect.any(Array), expect.any(Object));
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});
