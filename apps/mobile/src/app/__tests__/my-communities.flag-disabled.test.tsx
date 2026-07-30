/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import MyCommunitiesScreen from '../my-communities';

const mockRouterReplace = jest.fn();

// communities_v1 now ships enabled, so force it off here to exercise the
// route guard's flag-off branch regardless of the shipped default.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? false : actual.isFeatureEnabled(flag)) };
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

jest.mock('@/lib/use-communities', () => ({
  useMyCommunities: () => ({ communities: [], isLoading: false, error: null }),
}));

test('with communities_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<MyCommunitiesScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
