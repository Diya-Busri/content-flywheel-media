/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import EditProfileScreen from '../edit-profile';

// F4 (Year 1.5 frontend audit) — this was a silent-success flow (straight
// to router.back with no confirmation) before F4, and had no offline-
// awareness. Additive to edit-profile.mode-selection.test.tsx, which
// already covers the mode selector and updateProfile payload shape.

const mockUpdateProfile = jest.fn().mockResolvedValue({ ok: true });
const mockRouterBack = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    profile: {
      id: 'user-1',
      username: 'zolop_user',
      display_name: 'Zolop User',
      bio: null,
      avatar_path: null,
      banner_path: null,
      is_private: false,
      account_mode: 'personal',
      brand_logo_path: null,
    },
    updateProfile: mockUpdateProfile,
  }),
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
  router: { push: jest.fn(), back: (...args: unknown[]) => mockRouterBack(...args) },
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
  jest.clearAllMocks();
  mockUpdateProfile.mockResolvedValue({ ok: true });
  mockIsOnline = true;
});

test('a successful save shows the success notice before navigating back', async () => {
  const view = await render(<EditProfileScreen />);
  await fireEvent.press(view.getByText('Save changes'));

  await waitFor(() => expect(view.getByText('Saved!')).toBeTruthy());
  await waitFor(() => expect(mockRouterBack).toHaveBeenCalledTimes(1));
});

test('saving while offline shows a friendly message and never calls updateProfile', async () => {
  mockIsOnline = false;
  const view = await render(<EditProfileScreen />);
  await fireEvent.press(view.getByText('Save changes'));

  expect(mockUpdateProfile).not.toHaveBeenCalled();
  expect(view.getByText("You're offline. Connect to the internet to save your changes.")).toBeTruthy();
});

test('the Save changes button is disabled while offline', async () => {
  mockIsOnline = false;
  const view = await render(<EditProfileScreen />);
  expect(view.getByText('Save changes').parent?.props.accessibilityState.disabled).toBe(true);
});
