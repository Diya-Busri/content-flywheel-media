/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

import EditProfileScreen from '../edit-profile';

// Only variables prefixed with "mock" may be referenced inside a
// jest.mock() factory (Jest hoists jest.mock calls above other
// statements) — see post.replace.test.tsx's own note on this.
const mockUploadAvatar = jest.fn();
const mockRemoveAvatar = jest.fn();
const mockUploadBanner = jest.fn();
const mockRemoveBanner = jest.fn();
const mockUploadBrandLogo = jest.fn();
const mockRemoveBrandLogo = jest.fn();
const mockGetProfileMediaUrl = jest.fn();

// A mutable "current profile" the mocked useAuth() reads live, so a test
// can simulate refreshProfile() actually having run (mutate this, then
// view.rerender the screen) without needing real React state inside a
// jest.mock factory.
type MockProfile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  is_private: boolean;
  created_at: string;
  // Explicitly 'personal' — this suite is scoped to avatar/banner
  // removal, unrelated to Task 8.3's logo section. Left undefined here
  // would make supportsBrandLogo() evaluate true by accident (anything
  // !== 'personal'), rendering a logo section this suite never intends
  // to exercise — see edit-profile.brand-logo.test.tsx for that.
  account_mode: 'personal' | 'creator' | 'business';
  brand_logo_path: string | null;
};

let mockCurrentProfile: MockProfile = {
  id: 'user-1',
  username: 'zolop_user',
  display_name: 'Zolop User',
  bio: null,
  avatar_path: 'user-1/avatar-old.png',
  banner_path: 'user-1/banner-old.png',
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
  useAvatar: () => ({ uploadAvatar: mockUploadAvatar, removeAvatar: mockRemoveAvatar }),
  useBanner: () => ({ uploadBanner: mockUploadBanner, removeBanner: mockRemoveBanner }),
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

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: () => true };
});

// Drives whether the "has an avatar/banner" (non-null URL) or "fallback"
// (null URL) state renders — mirrors getProfileMediaUrl's real contract
// (null path -> null URL), without depending on a real Supabase client.
function urlFor(path: string | null) {
  return path ? `https://cdn.example.com/${path}` : null;
}

beforeEach(() => {
  mockCurrentProfile = {
    id: 'user-1',
    username: 'zolop_user',
    display_name: 'Zolop User',
    bio: null,
    avatar_path: 'user-1/avatar-old.png',
    banner_path: 'user-1/banner-old.png',
    is_private: false,
    created_at: 't0',
    account_mode: 'personal',
    brand_logo_path: null,
  };
  mockGetProfileMediaUrl.mockImplementation(urlFor);
  mockUploadAvatar.mockReset();
  mockUploadBanner.mockReset();
  mockUploadBrandLogo.mockReset();
  mockRemoveAvatar.mockReset().mockResolvedValue({ ok: true });
  mockRemoveBanner.mockReset().mockResolvedValue({ ok: true });
  mockRemoveBrandLogo.mockReset().mockResolvedValue({ ok: true });
});

afterEach(() => {
  Platform.OS = ORIGINAL_OS;
  jest.restoreAllMocks();
});

describe('on web', () => {
  beforeEach(() => {
    Platform.OS = 'web';
    window.confirm = jest.fn();
  });

  test('confirming removes the avatar and it falls back to the placeholder icon', async () => {
    (window.confirm as jest.Mock).mockReturnValue(true);
    // Simulates the real removeAvatar()'s effect: nulls the DB column,
    // which refreshProfile() would then reflect in profile.avatar_path.
    mockRemoveAvatar.mockImplementation(async () => {
      mockCurrentProfile = { ...mockCurrentProfile, avatar_path: null };
      return { ok: true };
    });

    const view = await render(<EditProfileScreen />);
    expect(view.getByLabelText('Change avatar')).toBeTruthy();

    fireEvent.press(view.getAllByText('Remove')[0]);
    await waitFor(() => expect(mockRemoveAvatar).toHaveBeenCalledTimes(1));

    view.rerender(<EditProfileScreen />);
    await waitFor(() => expect(view.getByLabelText('Add avatar')).toBeTruthy());
  });

  test('cancelling does not remove the avatar', async () => {
    (window.confirm as jest.Mock).mockReturnValue(false);

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getAllByText('Remove')[0]);

    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    expect(mockRemoveAvatar).not.toHaveBeenCalled();
    // Still showing the existing avatar — nothing changed.
    expect(view.getByLabelText('Change avatar')).toBeTruthy();
  });

  test('confirming removes the banner', async () => {
    (window.confirm as jest.Mock).mockReturnValue(true);
    mockRemoveBanner.mockImplementation(async () => {
      mockCurrentProfile = { ...mockCurrentProfile, banner_path: null };
      return { ok: true };
    });

    const view = await render(<EditProfileScreen />);
    expect(view.getByLabelText('Change banner')).toBeTruthy();

    // Second "Remove" text on screen belongs to the banner section.
    fireEvent.press(view.getAllByText('Remove')[1]);
    await waitFor(() => expect(mockRemoveBanner).toHaveBeenCalledTimes(1));

    view.rerender(<EditProfileScreen />);
    await waitFor(() => expect(view.getByLabelText('Add banner')).toBeTruthy());
  });

  test('cancelling does not remove the banner', async () => {
    (window.confirm as jest.Mock).mockReturnValue(false);

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getAllByText('Remove')[1]);

    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    expect(mockRemoveBanner).not.toHaveBeenCalled();
    expect(view.getByLabelText('Change banner')).toBeTruthy();
  });
});

describe('on native', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  test('avatar removal goes through Alert.alert, not window.confirm', async () => {
    const confirmSpy = jest.fn();
    window.confirm = confirmSpy;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getAllByText('Remove')[0]);

    await waitFor(() => expect(mockRemoveAvatar).toHaveBeenCalledTimes(1));
    expect(alertSpy).toHaveBeenCalledWith('Remove avatar?', undefined, expect.any(Array), expect.any(Object));
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  test('banner removal goes through Alert.alert, not window.confirm', async () => {
    const confirmSpy = jest.fn();
    window.confirm = confirmSpy;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getAllByText('Remove')[1]);

    await waitFor(() => expect(mockRemoveBanner).toHaveBeenCalledTimes(1));
    expect(alertSpy).toHaveBeenCalledWith('Remove banner?', undefined, expect.any(Array), expect.any(Object));
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  test('cancel button press on native does not remove anything', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'cancel')?.onPress?.();
    });

    const view = await render(<EditProfileScreen />);
    fireEvent.press(view.getAllByText('Remove')[0]);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
    expect(mockRemoveAvatar).not.toHaveBeenCalled();
  });
});
