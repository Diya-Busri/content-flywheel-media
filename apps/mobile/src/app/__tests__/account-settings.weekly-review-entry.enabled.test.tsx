/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

import AccountSettingsScreen from '../account-settings';

// Frontend audit F1 (Year 1.5) — the Weekly Review entry point in Account
// Settings. Same two-file-per-flag-value convention as discover.
// communities-section-enabled/disabled.test.tsx: this file exercises
// weekly_review_v1 = true, communities_v1/content_flywheel_v1 left at
// their real (false) defaults so only the Weekly Review section renders
// among the three flag-gated ones, keeping the assertions unambiguous.

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), replace: jest.fn() },
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'weekly_review_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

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

test('with weekly_review_v1 on, Account Settings shows a Weekly Review row that navigates to /weekly-review', async () => {
  const view = await render(<AccountSettingsScreen />);
  const row = view.getByText('View your weekly review');
  expect(row).toBeTruthy();
  fireEvent.press(row);
  expect(mockPush).toHaveBeenCalledWith('/weekly-review');
});
