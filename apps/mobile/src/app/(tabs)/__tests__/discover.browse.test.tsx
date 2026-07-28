/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// F10 (Launch Blocker 1) — the pre-query browse section. All these tests
// use an empty query (hasQuery === false) to exercise the browse branch;
// discover.retry.test.tsx and friends already cover the (unchanged)
// query-driven search branch with a non-empty query. Unlike search
// (a user-initiated action), the browse fetch is an automatic initial
// load — matching feed-context.tsx's own initial-load posture, it has no
// dedicated "offline, nothing attempted" state; a genuinely offline
// attempt just surfaces through the same friendly error + retry path as
// any other load failure (see use-search.ts's own comment).

const mockPush = jest.fn();
const mockRetryBrowse = jest.fn();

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

const BASE_MOCK = {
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
  browseItems: [],
  isBrowseLoading: false,
  browseError: null,
  hasBrowsed: false,
  retryBrowse: mockRetryBrowse,
};

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

beforeEach(() => {
  jest.clearAllMocks();
  mockUseSearchValue = { ...BASE_MOCK };
});

test('shows a loading indicator while the browse list is loading and nothing has loaded yet', async () => {
  mockUseSearchValue = { ...BASE_MOCK, isBrowseLoading: true, hasBrowsed: false };
  const view = await render(<DiscoverScreen />);
  expect(view.queryByText('Discover')).toBeNull();
});

test('shows a friendly error with a Try again action on a failed browse fetch', async () => {
  mockUseSearchValue = { ...BASE_MOCK, browseError: 'Could not load content to browse.', hasBrowsed: true };
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('Could not load content to browse.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRetryBrowse).toHaveBeenCalledTimes(1);
});

test('shows the empty-state message when the browse list has loaded with zero items', async () => {
  mockUseSearchValue = { ...BASE_MOCK, hasBrowsed: true, browseItems: [] };
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('Discover')).toBeTruthy();
  expect(view.getByText(/Nothing to browse yet/)).toBeTruthy();
});

test('renders browsable items through FeedItemCard', async () => {
  mockUseSearchValue = {
    ...BASE_MOCK,
    hasBrowsed: true,
    browseItems: [{ id: 'opp-1', kind: 'opportunity' }, { id: 'rec-1', kind: 'recommendation' }],
  };
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('item:opp-1')).toBeTruthy();
  expect(view.getByText('item:rec-1')).toBeTruthy();
});

test('shows a stale-results banner when offline with an already-loaded browse list', async () => {
  mockUseSearchValue = {
    ...BASE_MOCK,
    isOnline: false,
    hasBrowsed: true,
    browseItems: [{ id: 'opp-1', kind: 'opportunity' }],
  };
  const view = await render(<DiscoverScreen />);
  expect(view.getByText(/Results below may be out of date/)).toBeTruthy();
  expect(view.getByText('item:opp-1')).toBeTruthy();
});

test('renders at most a fixed preview of browse items, not the full list', async () => {
  mockUseSearchValue = {
    ...BASE_MOCK,
    hasBrowsed: true,
    browseItems: [
      { id: 'b1', kind: 'opportunity' },
      { id: 'b2', kind: 'recommendation' },
      { id: 'b3', kind: 'help_request' },
      { id: 'b4', kind: 'poll' },
      { id: 'b5', kind: 'offer' },
    ],
  };
  const view = await render(<DiscoverScreen />);
  // Preview cap is 3 — the first three render, the rest do not.
  expect(view.getByText('item:b1')).toBeTruthy();
  expect(view.getByText('item:b2')).toBeTruthy();
  expect(view.getByText('item:b3')).toBeTruthy();
  expect(view.queryByText('item:b4')).toBeNull();
  expect(view.queryByText('item:b5')).toBeNull();
});
