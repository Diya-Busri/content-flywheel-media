/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ContentFlywheelConnectionScreen from '../content-flywheel-connection';

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'content_flywheel_v1' ? true : actual.isFeatureEnabled(flag)),
  };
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

let mockConsentGranted = false;
let mockConnected = false;
const mockUpdateConsent = jest.fn().mockResolvedValue({ ok: true });
const mockConnect = jest.fn().mockResolvedValue({ ok: true });
const mockDisconnect = jest.fn().mockResolvedValue({ ok: true });

jest.mock('@/lib/use-content-flywheel-connection', () => ({
  useContentFlywheelConnection: () => ({
    isLoading: false,
    consentGranted: mockConsentGranted,
    connected: mockConnected,
    connectedAt: mockConnected ? '2026-01-01T00:00:00.000Z' : null,
    isSavingConsent: false,
    isConnecting: false,
    isDisconnecting: false,
    error: null,
    updateConsent: mockUpdateConsent,
    connect: mockConnect,
    disconnect: mockDisconnect,
    refresh: jest.fn(),
  }),
}));

beforeEach(() => {
  mockConsentGranted = false;
  mockConnected = false;
  jest.clearAllMocks();
});

test('when disconnected, shows a token field and Connect, never a Disconnect action', async () => {
  const view = await render(<ContentFlywheelConnectionScreen />);
  expect(view.getByText('Not connected')).toBeTruthy();
  expect(view.getByPlaceholderText('Paste the token from Content Flywheel')).toBeTruthy();
  expect(view.getByText('Connect')).toBeTruthy();
  expect(view.queryByText('Disconnect')).toBeNull();
});

test('when connected, shows Disconnect and connection status, never the token field', async () => {
  mockConnected = true;
  const view = await render(<ContentFlywheelConnectionScreen />);
  expect(view.getByText('Connected')).toBeTruthy();
  expect(view.getByText('Disconnect')).toBeTruthy();
  expect(view.queryByLabelText('Content Flywheel token')).toBeNull();
  expect(view.queryByText('Connect')).toBeNull();
});

test('toggling consent calls updateConsent independently of connection state', async () => {
  mockConnected = true;
  const view = await render(<ContentFlywheelConnectionScreen />);
  fireEvent(view.getByTestId('content-flywheel-consent-switch'), 'valueChange', true);
  await waitFor(() => expect(mockUpdateConsent).toHaveBeenCalledWith(true));
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockDisconnect).not.toHaveBeenCalled();
});

test('submitting a token calls connect and clears the field on success', async () => {
  const view = await render(<ContentFlywheelConnectionScreen />);
  const input = view.getByPlaceholderText('Paste the token from Content Flywheel');
  fireEvent.changeText(input, '  a-real-token  ');
  await waitFor(() => expect(input.props.value).toBe('  a-real-token  '));
  fireEvent.press(view.getByText('Connect'));
  await waitFor(() => expect(mockConnect).toHaveBeenCalledWith('  a-real-token  '));
  await waitFor(() => expect(input.props.value).toBe(''));
  expect(mockUpdateConsent).not.toHaveBeenCalled();
  expect(mockDisconnect).not.toHaveBeenCalled();
});

test('pressing Disconnect calls disconnect without touching consent', async () => {
  mockConnected = true;
  const view = await render(<ContentFlywheelConnectionScreen />);
  fireEvent.press(view.getByText('Disconnect'));
  await waitFor(() => expect(mockDisconnect).toHaveBeenCalled());
  expect(mockUpdateConsent).not.toHaveBeenCalled();
  expect(mockConnect).not.toHaveBeenCalled();
});
