/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CreateCommunityScreen from '../create-community';

const mockRouterReplace = jest.fn();

// communities_v1 defaults to false — no mock override needed, this file
// exercises the real default.
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

test('with communities_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<CreateCommunityScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
