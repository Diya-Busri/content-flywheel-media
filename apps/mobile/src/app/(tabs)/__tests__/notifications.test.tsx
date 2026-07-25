/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// F6 (Year 1.5 frontend audit) — no test existed for this screen before
// F6. Covers the new Try again retry button (refresh() already existed on
// useNotifications; this screen just never called it from its error
// state), plus baseline loading/error/empty states.

const mockRefresh = jest.fn().mockResolvedValue(undefined);
const mockMarkAllRead = jest.fn();
const mockLoadMore = jest.fn();

let mockNotifications: { id: string; body: string }[] = [];
let mockIsLoading = false;
let mockError: string | null = null;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  // Mirrors what React Navigation's real useFocusEffect does on a
  // still-focused screen: run the effect once on mount. Good enough for
  // this screen's own refresh-then-markAllRead behavior without needing
  // a real NavigationContainer in this test environment.
  useFocusEffect: (effect: () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('@/lib/notifications-context', () => ({
  useNotifications: () => ({
    notifications: mockNotifications,
    isLoading: mockIsLoading,
    isLoadingMore: false,
    hasMore: false,
    error: mockError,
    refresh: mockRefresh,
    loadMore: mockLoadMore,
    markAllRead: mockMarkAllRead,
  }),
}));

jest.mock('@/components/notifications/notification-row', () => ({
  NotificationRow: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import NotificationsScreen from '../notifications';

beforeEach(() => {
  jest.clearAllMocks();
  mockRefresh.mockResolvedValue(undefined);
  mockNotifications = [];
  mockIsLoading = false;
  mockError = null;
});

test('shows an empty state when there are no notifications', async () => {
  const view = await render(<NotificationsScreen />);
  expect(view.getByText('No notifications yet')).toBeTruthy();
});

test('shows no empty/error content while loading', async () => {
  mockIsLoading = true;
  const view = await render(<NotificationsScreen />);
  expect(view.queryByText('No notifications yet')).toBeNull();
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  mockError = 'Could not load your notifications.';
  const view = await render(<NotificationsScreen />);
  expect(view.getByText('Could not load your notifications.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalled();
});
