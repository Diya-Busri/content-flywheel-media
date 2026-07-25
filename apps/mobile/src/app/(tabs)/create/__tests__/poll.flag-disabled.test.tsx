/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CreatePollScreen from '../poll';

const mockRouterReplace = jest.fn();

// idea_polls_v1 defaults to false — no mock override needed, this file
// exercises the real default.
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

// The early "flag off" return happens after every hook call (rules of
// hooks), so useCreatePoll() — and therefore useAuth() — still runs.
// Stubbed the same way this screen's own real-flag test stubs use-polls.
jest.mock('@/lib/use-polls', () => ({
  useCreatePoll: () => ({ createPoll: jest.fn() }),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  // F3 — useConfirmDiscard's own useNavigation() call runs before this
  // screen's !POLLS_ENABLED early return (rules of hooks).
  useNavigation: () => ({ addListener: () => () => {} }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

test('with idea_polls_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<CreatePollScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
