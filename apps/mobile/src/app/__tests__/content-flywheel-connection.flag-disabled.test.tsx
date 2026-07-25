/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import ContentFlywheelConnectionScreen from '../content-flywheel-connection';

const mockRouterReplace = jest.fn();

// content_flywheel_v1 defaults to false — no mock override needed.
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-content-flywheel-connection', () => ({
  useContentFlywheelConnection: () => ({
    isLoading: false,
    consentGranted: false,
    connected: false,
    connectedAt: null,
    isSavingConsent: false,
    isConnecting: false,
    isDisconnecting: false,
    error: null,
    updateConsent: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    refresh: jest.fn(),
  }),
}));

test('with content_flywheel_v1 off, the screen renders nothing and redirects back', async () => {
  const view = await render(<ContentFlywheelConnectionScreen />);
  expect(view.toJSON()).toBeNull();
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
