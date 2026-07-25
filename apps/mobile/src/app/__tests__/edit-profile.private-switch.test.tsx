/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import EditProfileScreen from '../edit-profile';

// F8 (Year 1.5 frontend audit) — the Private account switch had no
// accessibilityRole/accessibilityState, unlike community/[id].tsx's own
// mute switch, which already got this right. A screen reader announced
// nothing beyond a generic control with no on/off state.

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: true }),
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
      is_private: true,
      account_mode: 'personal',
      brand_logo_path: null,
    },
    updateProfile: jest.fn().mockResolvedValue({ ok: true }),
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

test('the Private account switch has accessibilityRole switch and its state reflects the current value', async () => {
  const view = await render(<EditProfileScreen />);
  const toggle = view.getByRole('switch');
  expect(toggle.props.accessibilityState.checked).toBe(true);
});
