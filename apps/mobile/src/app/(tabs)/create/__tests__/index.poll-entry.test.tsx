/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CreateHubScreen from '../index';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

// No test file exists yet for this hub's own always-on entries (post,
// recommendation, opportunity, help_request) — this file is scoped
// narrowly to the one new, genuinely conditional behaviour Task 10.9
// introduces here, not a first full test suite for the whole screen.
// idea_polls_v1 defaults to false — no mock override needed, this file
// exercises the real default. See index.poll-entry.flag-enabled.test.tsx
// for the flag-on counterpart, kept in a separate file rather than
// toggling isFeatureEnabled via jest.resetModules() within one file —
// resetModules() re-instantiates React itself, breaking hooks.

test('with idea_polls_v1 off (the real default), no Poll row is shown', async () => {
  const view = await render(<CreateHubScreen />);
  expect(view.queryByText('Poll')).toBeNull();
});
