/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CreateOfferScreen from '../offer';

const mockRouterReplace = jest.fn();

// offers_v1 defaults to false — no mock override needed, this file
// exercises the real default. Mirrors poll.flag-disabled.test.tsx.
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-create-listing', () => ({
  useCreateFeedListing: () => ({ createFeedListing: jest.fn() }),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

test('with offers_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<CreateOfferScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
