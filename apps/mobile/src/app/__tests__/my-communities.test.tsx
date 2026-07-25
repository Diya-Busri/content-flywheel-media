/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import MyCommunitiesScreen from '../my-communities';

const mockRouterPush = jest.fn();

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

let mockCommunities: { id: string; name: string; role: 'owner' | 'member' }[] = [];
let mockIsLoading = false;
let mockError: string | null = null;

jest.mock('@/lib/use-communities', () => ({
  useMyCommunities: () => ({ communities: mockCommunities, isLoading: mockIsLoading, error: mockError }),
}));

beforeEach(() => {
  mockCommunities = [];
  mockIsLoading = false;
  mockError = null;
  jest.clearAllMocks();
});

test('shows an empty state when the caller belongs to no communities', async () => {
  const view = await render(<MyCommunitiesScreen />);
  expect(view.getByText('No communities yet')).toBeTruthy();
});

test('shows no empty/error/list content while loading', async () => {
  mockIsLoading = true;
  const view = await render(<MyCommunitiesScreen />);
  expect(view.queryByText('No communities yet')).toBeNull();
});

test('shows a friendly error state on failure', async () => {
  mockError = 'Could not load your communities.';
  const view = await render(<MyCommunitiesScreen />);
  expect(view.getByText('Could not load your communities.')).toBeTruthy();
});

test('lists each community and labels the owner row', async () => {
  mockCommunities = [
    { id: 'c1', name: 'Indie Hackers', role: 'owner' },
    { id: 'c2', name: 'Makers Guild', role: 'member' },
  ];
  const view = await render(<MyCommunitiesScreen />);
  expect(view.getByText('Indie Hackers')).toBeTruthy();
  expect(view.getByText('Owner')).toBeTruthy();
  expect(view.getByText('Makers Guild')).toBeTruthy();
});

test('tapping a community navigates to its detail screen', async () => {
  mockCommunities = [{ id: 'c1', name: 'Indie Hackers', role: 'owner' }];
  const view = await render(<MyCommunitiesScreen />);
  fireEvent.press(view.getByText('Indie Hackers'));
  await waitFor(() =>
    expect(mockRouterPush).toHaveBeenCalledWith({ pathname: '/community/[id]', params: { id: 'c1' } })
  );
});

test('the New community entry navigates to create-community', async () => {
  const view = await render(<MyCommunitiesScreen />);
  fireEvent.press(view.getByText('New community'));
  await waitFor(() => expect(mockRouterPush).toHaveBeenCalledWith('/create-community'));
});
