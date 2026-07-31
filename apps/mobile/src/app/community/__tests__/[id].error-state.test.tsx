/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

import CommunityDetailScreen from '../[id]';

// F4 (Year 1.5 frontend audit) — covers the two genuine gaps closed here:
// the error state never had a retry button (refresh() existed on
// useCommunity but was never called), and join/leave/mute had no
// offline-awareness. [id].community-detail.test.tsx already covers the
// happy-path membership/join/leave/mute behavior; this file is additive.

const mockRefresh = jest.fn();
const mockJoin = jest.fn().mockResolvedValue({ ok: true });
const mockLeave = jest.fn().mockResolvedValue({ ok: true });
const mockSetMute = jest.fn().mockResolvedValue({ ok: true });

let mockError: string | null = 'Could not load this community.';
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
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: 'community-1' }),
  useFocusEffect: () => {},
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: () => Promise.resolve(true),
}));

jest.mock('@/lib/use-communities', () => ({
  useCommunity: () => ({
    community: mockError ? null : { id: 'community-1', name: 'Indie Hackers', description: null, owner_id: 'owner-1' },
    ownerName: 'Ada',
    membership: { isMember: true, role: 'member', isMuted: false },
    memberCount: 5,
    isLoading: false,
    isMutating: false,
    error: mockError,
    refresh: mockRefresh,
    join: mockJoin,
    leave: mockLeave,
    setMute: mockSetMute,
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockError = 'Could not load this community.';
  mockIsOnline = true;
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  const view = await render(<CommunityDetailScreen />);
  expect(view.getByText('Could not load this community.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('Leave is disabled while offline', async () => {
  mockError = null;
  mockIsOnline = false;
  const view = await render(<CommunityDetailScreen />);

  const leaveButton = view.getByRole('button', { name: 'Leave' });
  expect(leaveButton.props.accessibilityState.disabled).toBe(true);

  fireEvent.press(leaveButton);
  expect(mockLeave).not.toHaveBeenCalled();
});

test('the mute switch is disabled while offline', async () => {
  mockError = null;
  mockIsOnline = false;
  const view = await render(<CommunityDetailScreen />);
  expect(view.getByRole('switch').props.disabled).toBe(true);
});

test('shows an offline notice for member actions while offline', async () => {
  mockError = null;
  mockIsOnline = false;
  const view = await render(<CommunityDetailScreen />);
  expect(view.getByText("You're offline. Connect to the internet to join, leave, or change settings.")).toBeTruthy();
});
