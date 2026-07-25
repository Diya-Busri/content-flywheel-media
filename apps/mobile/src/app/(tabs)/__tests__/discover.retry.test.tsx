/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// Frontend audit F2 (Year 1.5) — the Try again action in the error state.
const mockPush = jest.fn();
const mockRetry = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: () => null,
}));

jest.mock('@/lib/use-search', () => ({
  useSearch: () => ({
    query: 'zzznotfound',
    setQuery: jest.fn(),
    people: [],
    content: [],
    communities: [],
    isSearching: false,
    error: 'Search failed.',
    hasSearched: true,
    isOnline: true,
    retry: mockRetry,
    resultLimit: 20,
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('the error state shows a Try again action that calls retry()', async () => {
  const view = await render(<DiscoverScreen />);
  const button = view.getByText('Try again');
  expect(button).toBeTruthy();
  fireEvent.press(button);
  expect(mockRetry).toHaveBeenCalledTimes(1);
});
