/// <reference types="jest" />
import { render } from '@testing-library/react-native';

// Frontend audit F2 (Year 1.5) — a re-search (isSearching true, but
// hasSearched already true from a prior completed search) shows an
// inline loading indicator near the search bar rather than silently
// leaving the previous query's stale results on screen with no signal
// that a newer search is in flight.

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: () => null,
}));

jest.mock('@/lib/use-search', () => ({
  useSearch: () => ({
    query: 'alice',
    setQuery: jest.fn(),
    people: [{ id: 'p1', username: 'alice', display_name: 'Alice', avatar_path: null, is_private: false }],
    content: [],
    communities: [],
    isSearching: true,
    error: null,
    hasSearched: true,
    isOnline: true,
    retry: jest.fn(),
    resultLimit: 20,
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('re-searching while stale results are visible shows an inline loading indicator, not a full-screen one', async () => {
  const view = await render(<DiscoverScreen />);
  // The previous results are still visible underneath...
  expect(view.getByText('Alice')).toBeTruthy();
  // ...alongside an in-progress indicator (the search-bar one), not the
  // full-screen first-load spinner, which only shows when hasSearched is
  // false.
  expect(view.getByTestId('discover-search-indicator')).toBeTruthy();
});
