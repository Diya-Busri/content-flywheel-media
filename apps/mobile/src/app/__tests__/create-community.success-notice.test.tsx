/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CreateCommunityScreen from '../create-community';

// F4 (Year 1.5 frontend audit) — this was a silent-success flow (straight
// to router.replace with no confirmation) before F4, and had no
// offline-awareness. Additive to create-community.test.tsx, which already
// covers validation and the RPC failure path.

const mockRouterReplace = jest.fn();
const mockRpc = jest.fn();
let mockIsOnline = true;

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
});

test('a successful create shows the success notice before navigating to the new community', async () => {
  mockRpc.mockResolvedValue({ data: 'new-community-id', error: null });
  const view = await render(<CreateCommunityScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Indie Hackers'), 'Indie Hackers');
  await fireEvent.changeText(view.getByPlaceholderText('indie-hackers'), 'indie-hackers');
  await fireEvent.press(view.getByText('Create community'));

  await waitFor(() => expect(view.getByText('Community created!')).toBeTruthy());
  await waitFor(() =>
    expect(mockRouterReplace).toHaveBeenCalledWith({
      pathname: '/community/[id]',
      params: { id: 'new-community-id' },
    })
  );
});

test('submitting while offline shows a friendly message and never calls the RPC', async () => {
  mockIsOnline = false;
  const view = await render(<CreateCommunityScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Indie Hackers'), 'Indie Hackers');
  await fireEvent.changeText(view.getByPlaceholderText('indie-hackers'), 'indie-hackers');
  await fireEvent.press(view.getByText('Create community'));

  expect(mockRpc).not.toHaveBeenCalled();
  expect(view.getByText("You're offline. Connect to the internet to create a community.")).toBeTruthy();
});

test('the Create community button is disabled while offline', async () => {
  mockIsOnline = false;
  const view = await render(<CreateCommunityScreen />);
  expect(view.getByText('Create community').parent?.props.accessibilityState.disabled).toBe(true);
});
