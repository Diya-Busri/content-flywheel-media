/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

import MyCommunitiesScreen from '../my-communities';

// F4 (Year 1.5 frontend audit) — the error state never had a retry button
// (refresh() existed on useMyCommunities but was never called). Additive
// to my-communities.test.tsx, which already covers loading/empty/list/
// navigation.

const mockRefresh = jest.fn();

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-communities', () => ({
  useMyCommunities: () => ({
    communities: [],
    isLoading: false,
    error: 'Could not load your communities.',
    refresh: mockRefresh,
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('a load failure shows a Try again button that calls refresh', async () => {
  const view = await render(<MyCommunitiesScreen />);
  expect(view.getByText('Could not load your communities.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
