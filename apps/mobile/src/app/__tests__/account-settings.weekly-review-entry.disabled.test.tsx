/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import AccountSettingsScreen from '../account-settings';

// Frontend audit F1 (Year 1.5) — weekly_review_v1 defaults to false, no
// mock override needed, this file exercises the real default. Confirms
// the Weekly Review row is not rendered at all when the flag is off —
// not just unreachable, genuinely absent from the tree.

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: { user: { email: 'test@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', new_email: null } },
    phone: null,
    phoneVerifiedAt: null,
    latestLegalConsent: null,
    marketingPreference: null,
    updateMarketingPreference: jest.fn(),
    resendConfirmationEmail: jest.fn(),
    signOut: jest.fn(),
  }),
}));

jest.mock('@/lib/goal-context', () => ({
  useGoals: () => ({
    contentAnalysisConsent: false,
    updateContentAnalysisConsent: jest.fn(),
  }),
}));

test('with weekly_review_v1 off, Account Settings renders no Weekly Review row', async () => {
  const view = await render(<AccountSettingsScreen />);
  expect(view.queryByText('View your weekly review')).toBeNull();
  expect(view.queryByText('Weekly review')).toBeNull();
});
