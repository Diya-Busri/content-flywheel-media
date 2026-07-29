/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import WeeklyReviewScreen from '../weekly-review';

const mockRouterReplace = jest.fn();

// weekly_review_v1 now ships enabled by default, so this file forces it
// back off to exercise the disabled contract — mirroring the enabled
// counterpart's own isFeatureEnabled mock (other flags keep their real
// values).
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'weekly_review_v1' ? false : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-weekly-review', () => ({
  useWeeklyReview: () => ({ review: null, isLoading: false, error: null, refresh: jest.fn() }),
}));

jest.mock('@/lib/use-app-events', () => ({
  useAppEvents: () => ({ recordEvent: jest.fn() }),
}));

test('with weekly_review_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<WeeklyReviewScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
