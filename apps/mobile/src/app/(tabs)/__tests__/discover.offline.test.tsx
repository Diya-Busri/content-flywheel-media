/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// Frontend audit F2 (Year 1.5) — the offline state: distinct copy (not a
// raw error string), the query preserved in the search box, and a Try
// again action — but no automatic re-search, per the approved design
// (retry is the only thing that fires a new request).

const mockRetry = jest.fn();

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
    people: [],
    content: [],
    communities: [],
    isSearching: false,
    error: null,
    hasSearched: false,
    isOnline: false,
    retry: mockRetry,
    resultLimit: 20,
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('offline with a never-completed search shows an offline message, preserves the query, and offers Try again', async () => {
  const view = await render(<DiscoverScreen />);
  expect(view.getByText("You're offline")).toBeTruthy();
  expect(view.getByDisplayValue('alice')).toBeTruthy();
  const button = view.getByText('Try again');
  fireEvent.press(button);
  expect(mockRetry).toHaveBeenCalledTimes(1);
});
