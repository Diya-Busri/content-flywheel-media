/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// The Suggested Accounts module lives in the no-query Discover hub, inside
// the populated-browse ScrollView (so browseItems is non-empty here to mount
// it). It reuses navigate-only PersonResultRow; there is no follow
// affordance to exercise. Follows the discover.browse.test.tsx harness.

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: ({ item }: { item: { id: string } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`item:${item.id}`}</Text>;
  },
}));

let mockUseSearchValue: Record<string, unknown>;
jest.mock('@/lib/use-search', () => ({
  useSearch: () => mockUseSearchValue,
}));

let mockSuggested: Record<string, unknown>;
jest.mock('@/lib/use-suggested-accounts', () => ({
  useSuggestedAccounts: () => mockSuggested,
}));

// Suggested-account rows now carry an inline Follow button (useFollowAccount →
// useAuth, useNetworkStatus); stub both so the rows render without providers.
jest.mock('@/lib/use-follow', () => ({
  useFollowAccount: () => ({ follow: jest.fn().mockResolvedValue({ ok: true }), unfollow: jest.fn() }),
}));
jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: true }),
}));

// Non-empty browseItems so the hub ScrollView (which contains the Suggested
// Accounts section) is mounted; empty query keeps us in the browse branch.
const BASE_SEARCH = {
  query: '',
  setQuery: jest.fn(),
  people: [],
  content: [],
  communities: [],
  isSearching: false,
  error: null,
  hasSearched: false,
  isOnline: true,
  retry: jest.fn(),
  resultLimit: 20,
  // Browse renders BrowsePreviewRow, which reads the item's payload — give it
  // a real per-kind payload so the row renders (this suite only needs the
  // ScrollView mounted, not the browse content itself).
  browseItems: [{ id: 'b1', kind: 'opportunity', opportunity: { title: 'Browse item', description: 'd' } }],
  isBrowseLoading: false,
  browseError: null,
  hasBrowsed: true,
  retryBrowse: jest.fn(),
};

const ALICE = { id: 'p1', username: 'alice', display_name: 'Alice', avatar_path: null, is_private: false };

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

beforeEach(() => {
  jest.clearAllMocks();
  mockUseSearchValue = { ...BASE_SEARCH };
  mockSuggested = { accounts: [] };
});

test('renders the Suggested accounts section with a row when suggestions load', async () => {
  mockSuggested = { accounts: [ALICE] };

  const view = await render(<DiscoverScreen />);

  expect(view.getByText('Suggested accounts')).toBeTruthy();
  expect(view.getByText('Alice')).toBeTruthy();
  // Browse (an existing module) is still present, now as compact rows.
  expect(view.getByText('Browse')).toBeTruthy();
  expect(view.getByText('Browse item')).toBeTruthy();
});

test('tapping a suggested account navigates to their profile', async () => {
  mockSuggested = { accounts: [ALICE] };

  const view = await render(<DiscoverScreen />);
  fireEvent.press(view.getByLabelText("View Alice's profile"));

  expect(mockPush).toHaveBeenCalledWith('/profile/alice');
});

test('omits the Suggested accounts section when there are no suggestions', async () => {
  mockSuggested = { accounts: [] };

  const view = await render(<DiscoverScreen />);

  expect(view.queryByText('Suggested accounts')).toBeNull();
  // Browse still renders — the hub is otherwise unchanged.
  expect(view.getByText('Browse')).toBeTruthy();
});

test('caps the Suggested accounts preview to the first few, not the full list', async () => {
  const accounts = Array.from({ length: 5 }, (_, i) => ({
    id: `p${i}`,
    username: `user${i}`,
    display_name: `User ${i}`,
    avatar_path: null,
    is_private: false,
  }));
  mockSuggested = { accounts };

  const view = await render(<DiscoverScreen />);

  // Preview cap is 3 — the top three render, the rest do not.
  expect(view.getByText('User 0')).toBeTruthy();
  expect(view.getByText('User 1')).toBeTruthy();
  expect(view.getByText('User 2')).toBeTruthy();
  expect(view.queryByText('User 3')).toBeNull();
  expect(view.queryByText('User 4')).toBeNull();
});
