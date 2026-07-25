/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CommunityDetailScreen from '../[id]';

const mockRouterReplace = jest.fn();

// communities_v1 defaults to false — no mock override needed.
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  useLocalSearchParams: () => ({ id: 'community-1' }),
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-communities', () => ({
  useCommunity: () => ({
    community: null,
    ownerName: null,
    membership: { isMember: false, role: null, isMuted: false },
    memberCount: null,
    isLoading: false,
    isMutating: false,
    error: null,
    join: jest.fn(),
    leave: jest.fn(),
    setMute: jest.fn(),
  }),
}));

test('with communities_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<CommunityDetailScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
