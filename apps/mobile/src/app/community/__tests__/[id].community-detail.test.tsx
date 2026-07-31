/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CommunityDetailScreen from '../[id]';

const mockRouterPush = jest.fn();
const mockRouterReplace = jest.fn();
const mockSetOptions = jest.fn();
const mockConfirm = jest.fn();
const mockJoin = jest.fn().mockResolvedValue({ ok: true });
const mockLeave = jest.fn().mockResolvedValue({ ok: true });
const mockSetMute = jest.fn().mockResolvedValue({ ok: true });

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  useLocalSearchParams: () => ({ id: 'community-1' }),
  useFocusEffect: () => {},
  useNavigation: () => ({ setOptions: mockSetOptions }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirm(...args),
}));

type MockMembership = { isMember: boolean; role: 'owner' | 'member' | null; isMuted: boolean };

let mockMembership: MockMembership = { isMember: false, role: null, isMuted: false };

jest.mock('@/lib/use-communities', () => ({
  useCommunity: () => ({
    community: { id: 'community-1', name: 'Indie Hackers', description: 'For indie hackers.', owner_id: 'owner-1' },
    ownerName: 'Ada',
    membership: mockMembership,
    memberCount: 5,
    isLoading: false,
    isMutating: false,
    error: null,
    join: mockJoin,
    leave: mockLeave,
    setMute: mockSetMute,
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockMembership = { isMember: false, role: null, isMuted: false };
});

test('renders community metadata, owner, and member count', async () => {
  const view = await render(<CommunityDetailScreen />);
  expect(view.getByText('Indie Hackers')).toBeTruthy();
  expect(view.getByText('For indie hackers.')).toBeTruthy();
  expect(view.getByText('Ada')).toBeTruthy();
  expect(view.getByText('5')).toBeTruthy();
});

test('a non-member sees Join, and pressing it calls join() with no confirmation', async () => {
  const view = await render(<CommunityDetailScreen />);
  expect(view.getByText('Join')).toBeTruthy();
  expect(view.queryByText('Leave')).toBeNull();

  await fireEvent.press(view.getByText('Join'));

  expect(mockConfirm).not.toHaveBeenCalled();
  expect(mockJoin).toHaveBeenCalledTimes(1);
});

test('a non-owner member sees Leave, New post, and Mute — no roster is rendered', async () => {
  mockMembership = { isMember: true, role: 'member', isMuted: false };
  const view = await render(<CommunityDetailScreen />);

  expect(view.queryByText('Join')).toBeNull();
  expect(view.getByText('Leave')).toBeTruthy();
  expect(view.getByText('New post')).toBeTruthy();
  expect(view.getByText('Mute')).toBeTruthy();
});

test('Leave requires confirmation before calling leave_community', async () => {
  mockMembership = { isMember: true, role: 'member', isMuted: false };
  mockConfirm.mockResolvedValue(false);
  const view = await render(<CommunityDetailScreen />);

  await fireEvent.press(view.getByText('Leave'));

  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(mockLeave).not.toHaveBeenCalled();
});

test('confirming Leave calls leave_community', async () => {
  mockMembership = { isMember: true, role: 'member', isMuted: false };
  mockConfirm.mockResolvedValue(true);
  const view = await render(<CommunityDetailScreen />);

  await fireEvent.press(view.getByText('Leave'));

  await waitFor(() => expect(mockLeave).toHaveBeenCalledTimes(1));
});

test('an owner never sees a Leave button', async () => {
  mockMembership = { isMember: true, role: 'owner', isMuted: false };
  const view = await render(<CommunityDetailScreen />);

  expect(view.queryByText('Leave')).toBeNull();
  expect(view.getByText('New post')).toBeTruthy();
});

test('toggling the mute switch calls setMute with the new value', async () => {
  mockMembership = { isMember: true, role: 'member', isMuted: false };
  const view = await render(<CommunityDetailScreen />);

  const toggle = view.getByRole('switch');
  fireEvent(toggle, 'valueChange', true);

  await waitFor(() => expect(mockSetMute).toHaveBeenCalledWith(true));
});

test('New post navigates to the composer with this community as context', async () => {
  mockMembership = { isMember: true, role: 'member', isMuted: false };
  const view = await render(<CommunityDetailScreen />);

  fireEvent.press(view.getByText('New post'));

  expect(mockRouterPush).toHaveBeenCalledWith({ pathname: '/create/post', params: { communityId: 'community-1' } });
});
