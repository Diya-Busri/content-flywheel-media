/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// F5 (Year 1.5 frontend audit) — no test existed for this screen before
// F5. Covers the new Try again retry button (refresh() existed on
// useOfferAnalytics but was never called), same shape as F4's Task #76.

const mockRefresh = jest.fn();

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'offers_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: () => ({ offerId: 'offer-1' }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-offer-analytics', () => ({
  useOfferAnalytics: () => ({
    analytics: null,
    isLoading: false,
    error: 'Could not load this offer’s analytics.',
    refresh: mockRefresh,
  }),
  computeClickThroughRate: () => null,
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import OfferAnalyticsScreen from '../[offerId]';

beforeEach(() => {
  jest.clearAllMocks();
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  const view = await render(<OfferAnalyticsScreen />);
  expect(view.getByText('Could not load this offer’s analytics.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
